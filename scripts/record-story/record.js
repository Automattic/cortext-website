// Records the homepage story from a real Cortext: 2x frames straight from
// Chrome's screencast, plus events.jsonl (cursor and clicks) for render.py and
// marks.json (when each step starts). Run through record.sh.
const { chromium } = require( 'playwright' );
const fs = require( 'fs' );
const path = require( 'path' );

const B = process.env.CORTEXT_URL || 'http://127.0.0.1:9431';
const OUT = process.env.OUT || path.join( __dirname, 'out' );
const NOTION_EXPORT = process.env.NOTION_EXPORT || path.join( __dirname, 'reading-list-notion-export.zip' );
const story = require( './story.json' );
const W = story.viewport.width, H = story.viewport.height;
// Space Chrome's own window frame takes in headless mode.
const WINDOW_CHROME = 87;

( async () => {
	fs.rmSync( path.join( OUT, 'frames' ), { recursive: true, force: true } );
	fs.mkdirSync( path.join( OUT, 'frames' ), { recursive: true } );
	const b = await chromium.launch( { channel: 'chrome', args: [ `--window-size=${ W },${ H + WINDOW_CHROME }`, '--force-device-scale-factor=2' ] } );
	const ctx = await b.newContext( { viewport: null } );
	const p = await ctx.newPage();
	const fr = () => p.frameLocator( 'iframe[name="editor-canvas"]' );
	// A busy machine can take a while to load the app the first time.
	p.setDefaultTimeout( 60000 );
	p.setDefaultNavigationTimeout( 120000 );

	// Set up off camera: open the book, close the inspector.
	await p.goto( B + '/wp-admin/admin.php?page=cortext' );
	await p.waitForTimeout( 5000 );
	const inner = await p.evaluate( () => [ innerWidth, innerHeight ] );
	if ( inner[ 0 ] !== W || inner[ 1 ] !== H ) {
		throw new Error( `Viewport is ${ inner.join( 'x' ) }, expected ${ W }x${ H }. Adjust WINDOW_CHROME.` );
	}
	// Bookshelf starts as a table.
	await p.getByRole( 'button', { name: 'Search or run a command' } ).click();
	await p.keyboard.type( 'Bookshelf' );
	await p.waitForTimeout( 2000 );
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 4000 );
	await fr().getByRole( 'button', { name: 'Layout' } ).first().click();
	await p.waitForTimeout( 600 );
	await p.getByRole( 'menuitemradio', { name: 'Table' } ).click();
	await p.waitForTimeout( 1500 );
	await p.getByRole( 'button', { name: 'Search or run a command' } ).click();
	await p.keyboard.type( 'Pride and Prejudice' );
	await p.waitForTimeout( 2000 );
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 4000 );
	await p.getByRole( 'button', { name: 'Close inspector' } ).click( { timeout: 800 } ).catch( () => {} );
	await p.mouse.move( 900, 500 );
	await p.waitForTimeout( 1500 );

	// Start capturing.
	const cdp = await ctx.newCDPSession( p );
	const frames = [];
	cdp.on( 'Page.screencastFrame', async ( f ) => {
		const file = path.join( OUT, 'frames', `${ String( frames.length ).padStart( 5, '0' ) }.jpg` );
		fs.writeFileSync( file, Buffer.from( f.data, 'base64' ) );
		frames.push( { file, ts: f.metadata.timestamp } );
		await cdp.send( 'Page.screencastFrameAck', { sessionId: f.sessionId } ).catch( () => {} );
	} );
	await cdp.send( 'Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W * 2, maxHeight: H * 2 } );
	await p.waitForTimeout( 300 );
	const t0 = Date.now() / 1000;
	const now = () => Date.now() / 1000 - t0;
	const events = [ { type: 'header', display: { w: W, h: H }, scale: 1 } ];
	const marks = [];
	const mark = ( name ) => {
		marks.push( { name, t: now() } );
		console.log( 'step', name );
	};

	let cur = { x: 900, y: 500 };
	const ease = ( t ) => ( t < 0.5 ? 4 * t * t * t : 1 - Math.pow( -2 * t + 2, 3 ) / 2 );
	async function moveTo( x, y, ms = 800 ) {
		const steps = Math.max( 1, Math.round( ms / 16 ) );
		const from = { ...cur };
		for ( let i = 1; i <= steps; i++ ) {
			const k = ease( i / steps );
			const nx = from.x + ( x - from.x ) * k;
			const ny = from.y + ( y - from.y ) * k;
			await p.mouse.move( nx, ny );
			events.push( { type: 'move', t: now(), x: nx, y: ny, cursor: 'default' } );
			await p.waitForTimeout( 8 );
		}
		cur = { x, y };
	}
	async function boxOf( loc ) {
		const bb = await loc.boundingBox();
		return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, bb };
	}
	async function clickOn( loc, ms = 800 ) {
		const { x, y, bb } = await boxOf( loc );
		await moveTo( x, y, ms );
		events.push( { type: 'move', t: now(), x, y, cursor: 'pointer' } );
		await p.waitForTimeout( 250 );
		events.push( { type: 'down', t: now(), x, y, bbox: [ bb.x, bb.y, bb.width, bb.height ] } );
		await p.mouse.down();
		await p.waitForTimeout( 90 );
		await p.mouse.up();
		events.push( { type: 'up', t: now(), x, y } );
	}

	async function typeText( text ) {
		await p.keyboard.type( text, { delay: 55 } );
	}
	async function openWithPalette( query ) {
		await clickOn( p.getByRole( 'button', { name: 'Search or run a command' } ) );
		await p.waitForTimeout( 300 );
		await typeText( query );
		await p.waitForTimeout( 1400 );
		await p.keyboard.press( 'Enter' );
		await p.waitForTimeout( 2600 );
		await p.getByRole( 'button', { name: 'Close inspector' } ).click( { timeout: 800 } ).catch( () => {} );
	}
	// dnd-kit needs a real pointer drag, in small steps.
	async function dragTo( from, to ) {
		const a = await boxOf( from );
		const b = await boxOf( to );
		await moveTo( a.x, a.y, 700 );
		events.push( { type: 'down', t: now(), x: a.x, y: a.y, bbox: [ a.bb.x, a.bb.y, a.bb.width, a.bb.height ] } );
		await p.mouse.down();
		await p.waitForTimeout( 200 );
		await moveTo( a.x + 12, a.y + 6, 150 );
		await moveTo( b.x, b.y, 1100 );
		await p.waitForTimeout( 300 );
		await p.mouse.up();
		events.push( { type: 'up', t: now(), x: b.x, y: b.y } );
	}
	const scrollCanvas = ( top ) => fr().locator( 'body' ).evaluate( ( body, y ) => body.ownerDocument.defaultView.scrollTo( { top: y, behavior: 'smooth' } ), top );
	const clearSelection = () => p.evaluate( () => window.wp?.data?.dispatch( 'core/block-editor' ).clearSelectedBlock() );

	// 1. The book's page.
	mark( 'page' );
	await p.waitForTimeout( 1200 );
	await moveTo( 560, 300, 1200 );
	await p.waitForTimeout( 1400 );

	// 2. Its fields.
	mark( 'fields' );
	for ( const label of [ 'Author', 'Year', 'Genre', 'Status' ] ) {
		const { y } = await boxOf( fr().locator( '.cortext-row-detail__property-label', { hasText: label } ).first() );
		await moveTo( 700, y, 650 );
		await p.waitForTimeout( 450 );
	}
	await p.waitForTimeout( 600 );

	// 3. Mention another page with @.
	mark( 'mention' );
	await scrollCanvas( 420 );
	await p.waitForTimeout( 900 );
	const intro = fr().locator( 'p.block-editor-rich-text__editable' ).first();
	await clickOn( intro, 700 );
	await p.keyboard.press( 'End' );
	await p.keyboard.press( 'Enter' );
	await typeText( 'Next on the list: more by @Jane' );
	await p.waitForTimeout( 1300 );
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 1800 );

	// 4. One page, several kinds: add the Recommendation trait.
	mark( 'trait' );
	await clearSelection();
	// Leave room under "Add trait" for the picker to show Recommendation.
	await scrollCanvas( 630 );
	await p.waitForTimeout( 900 );
	await clickOn( fr().getByRole( 'button', { name: 'Add trait' } ).first() );
	await p.waitForTimeout( 1100 );
	await clickOn( p.locator( '.components-popover button', { hasText: 'Recommendation' } ).first(), 700 );
	await fr().getByText( 'Recommended by' ).first().waitFor( { timeout: 15000 } );
	await p.waitForTimeout( 700 );
	// Its own properties: say why.
	await clickOn( fr().locator( '.cortext-row-detail__property', { hasText: 'Why' } ).first(), 700 );
	await p.waitForTimeout( 400 );
	await typeText( 'Funnier than I remembered.' );
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 1400 );

	// 5. The same document, in both collections.
	mark( 'both' );
	await clickOn( p.getByRole( 'button', { name: /In 2 collections/ } ).first() );
	await p.waitForTimeout( 1300 );
	await clickOn( p.locator( '.components-popover a, .components-popover button, [role=menuitem]', { hasText: 'Recommendations' } ).first(), 700 );
	await p.waitForTimeout( 2600 );
	await p.getByRole( 'button', { name: 'Close inspector' } ).click( { timeout: 800 } ).catch( () => {} );
	await moveTo( 480, 22, 900 ); // the breadcrumb: Recommendations
	await p.waitForTimeout( 1500 );
	await moveTo( 560, 330, 900 ); // Recommendation first, Book below
	await p.waitForTimeout( 2200 );

	// 6. Into the collection.
	mark( 'collection' );
	await openWithPalette( 'Bookshelf' );
	await fr().locator( 'a.cortext-relation-ref', { hasText: 'Jane Austen' } ).nth( 1 ).waitFor( { timeout: 30000 } );
	mark( 'table-ready' );
	await clearSelection();
	await scrollCanvas( 330 );
	await moveTo( 560, 470, 900 );
	await p.waitForTimeout( 1600 );

	// 7. The link goes both ways: open the author from the table.
	mark( 'author' );
	await clickOn( fr().locator( 'a.cortext-relation-ref', { hasText: 'Jane Austen' } ).nth( 1 ) );
	await p.waitForTimeout( 2200 );
	await moveTo( 980, 450, 900 );
	await p.waitForTimeout( 2200 );
	await clickOn( p.getByRole( 'button', { name: 'Close' } ).last(), 700 );
	await p.waitForTimeout( 1000 );

	// 8. Plan it on a board, by status.
	mark( 'board' );
	await clickOn( fr().getByRole( 'button', { name: 'Layout' } ).first() );
	await p.waitForTimeout( 600 );
	await clickOn( p.getByRole( 'menuitemradio', { name: 'Board' } ), 600 );
	await p.waitForTimeout( 1500 );
	await clickOn( fr().getByRole( 'button', { name: 'Board columns' } ).first() );
	await p.waitForTimeout( 600 );
	await clickOn( p.getByRole( 'menuitemradio', { name: 'Status' } ), 600 );
	await p.waitForTimeout( 1500 );
	await clearSelection();
	await scrollCanvas( 330 );
	await p.waitForTimeout( 1000 );
	await dragTo(
		fr().getByRole( 'button', { name: 'Move: Emma' } ).first(),
		fr().locator( 'section.cortext-board__column' ).filter( { hasText: /^\s*Finished/ } ).first()
	);
	await p.waitForTimeout( 1800 );

	// 9. A wall of covers.
	mark( 'grid' );
	await clearSelection();
	await scrollCanvas( 330 );
	await p.waitForTimeout( 900 );
	await clickOn( fr().getByRole( 'button', { name: 'Layout' } ).first() );
	await p.waitForTimeout( 700 );
	await clickOn( p.getByRole( 'menuitemradio', { name: 'Grid' } ), 600 );
	await p.waitForTimeout( 1500 );
	await moveTo( 1240, H - 40, 700 ); // out of the way, also deselects the block
	await p.mouse.click( 1240, H - 40 );
	await scrollCanvas( 470 );
	await p.waitForTimeout( 1200 );
	await moveTo( 780, 330, 1000 );
	await p.waitForTimeout( 2500 );

	// 10. Bring a Notion export.
	mark( 'import' );
	// Settings opens on Import.
	await clickOn( p.locator( '.cortext-sidebar' ).getByRole( 'button', { name: 'Settings' } ).last() );
	await p.waitForTimeout( 1800 );
	// Upload opens a drop zone; hand it the file as a drop would.
	await clickOn( p.getByRole( 'button', { name: 'Upload' } ) );
	await p.waitForTimeout( 900 );
	await p.locator( 'input[type=file]' ).first().setInputFiles( NOTION_EXPORT );
	await p.getByText( 'What should we bring over?' ).waitFor( { timeout: 60000 } );
	await p.waitForTimeout( 800 );
	await clickOn( p.getByRole( 'checkbox' ).first() );
	await p.waitForTimeout( 500 );
	await clickOn( p.getByRole( 'button', { name: /^Import/ } ).last() );
	await p.getByText( /documents imported/ ).waitFor( { timeout: 90000 } );
	await p.waitForTimeout( 1200 );
	await clickOn( p.getByRole( 'button', { name: 'Open' } ).or( p.getByRole( 'link', { name: 'Open' } ) ).first() );
	await fr().getByText( 'Middlemarch' ).first().waitFor( { timeout: 30000 } );
	await p.waitForTimeout( 1200 );
	await moveTo( 700, 420, 1000 );
	await p.waitForTimeout( 2500 );
	mark( 'end' );

	await cdp.send( 'Page.stopScreencast' );
	await b.close();

	// Frames arrive only when something changes; give each one the time until the next.
	const start = frames[ 0 ].ts;
	const lines = [];
	frames.forEach( ( f, i ) => {
		const next = i + 1 < frames.length ? frames[ i + 1 ].ts : f.ts + 0.5;
		lines.push( `file '${ f.file }'`, `duration ${ Math.max( 0.001, next - f.ts ).toFixed( 4 ) }` );
	} );
	lines.push( `file '${ frames.at( -1 ).file }'` );
	fs.writeFileSync( path.join( OUT, 'frames.txt' ), lines.join( '\n' ) );
	// Events use the wall clock; shift them onto the first frame's clock.
	const shift = t0 - start;
	const shifted = events.map( ( e ) => ( e.t === undefined ? e : { ...e, t: e.t + shift } ) );
	fs.writeFileSync( path.join( OUT, 'events.jsonl' ), shifted.map( ( e ) => JSON.stringify( e ) ).join( '\n' ) + '\n' );
	// The screencast stops sending frames once the page is still, so the video
	// can end before the last mark.
	const duration = frames.at( -1 ).ts - start;
	const byName = Object.fromEntries( marks.map( ( m ) => [ m.name, +Math.min( m.t + shift, duration ).toFixed( 3 ) ] ) );
	fs.writeFileSync( path.join( OUT, 'marks.json' ), JSON.stringify( byName, null, 1 ) );
	console.log( 'frames', frames.length, 'duration', ( frames.at( -1 ).ts - start ).toFixed( 1 ), 'marks', JSON.stringify( marks.map( ( m ) => [ m.name, +( m.t + shift ).toFixed( 2 ) ] ) ) );
} )();
