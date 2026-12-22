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
	// Enter only once the palette lists the document, highlighted: on a busy
	// machine the search answers late, and Enter would pick something else.
	const paletteResult = ( query ) =>
		p.locator( '[cmdk-item][aria-selected="true"]', { hasText: query } ).first().waitFor( { timeout: 120000 } );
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
	await paletteResult( 'Bookshelf' );
	await p.keyboard.press( 'Enter' );
	await fr().getByRole( 'button', { name: 'Layout' } ).first().click( { timeout: 120000 } );
	await p.waitForTimeout( 600 );
	await p.getByRole( 'menuitemradio', { name: 'Table' } ).click();
	await p.waitForTimeout( 1500 );
	await p.getByRole( 'button', { name: 'Search or run a command' } ).click();
	await p.keyboard.type( 'Pride and Prejudice' );
	await paletteResult( 'Pride and Prejudice' );
	await p.keyboard.press( 'Enter' );
	await fr().locator( '.cortext-row-detail__property-label', { hasText: 'Author' } ).first().waitFor( { timeout: 120000 } );
	await p.waitForTimeout( 2000 );
	// The document details open with each document; the recording shows the canvas.
	await p.getByRole( 'button', { name: 'Close document details' } ).click( { timeout: 30000 } );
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
	// Waits for loading happen off camera: the video cuts from the click to
	// the loaded page, so a slow machine never shows skeletons or dead time.
	const gaps = [];
	async function cut( ready ) {
		const start = now();
		await ready();
		// The screencast only sends a frame when something repaints. Nudge an
		// invisible pixel and wait for that frame: it is the loaded page, and
		// the cut lands on it.
		const count = frames.length;
		await p.evaluate( () => {
			const dot = document.getElementById( 'record-repaint' ) ?? document.body.appendChild( Object.assign( document.createElement( 'div' ), { id: 'record-repaint' } ) );
			dot.style.cssText = `position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:2147483647;pointer-events:none;background:rgba(0,0,0,${ dot.style.background.includes( '0.01' ) ? 0.02 : 0.01 })`;
		} );
		for ( let i = 0; i < 40 && frames.length === count; i++ ) {
			await p.waitForTimeout( 50 );
		}
		const end = frames.length > count ? frames.at( -1 ).ts - t0 - 0.001 : now();
		gaps.push( [ start, Math.max( start, end ) ] );
	}
	// The document details may open with a document; the recording shows the canvas.
	const closeDetails = async () => {
		const close = p.getByRole( 'button', { name: 'Close document details' } );
		if ( await close.isVisible() ) {
			await close.click();
		}
	};
	// Every cover in the canvas has loaded.
	const imagesLoaded = () =>
		fr().locator( 'body' ).evaluate( ( body ) =>
			new Promise( ( resolve ) => {
				const check = () =>
					[ ...body.ownerDocument.images ].every( ( img ) => img.complete ) ? resolve() : setTimeout( check, 200 );
				check();
			} )
		);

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
	async function openWithPalette( query, ready ) {
		await clickOn( p.getByRole( 'button', { name: 'Search or run a command' } ) );
		await p.waitForTimeout( 300 );
		await typeText( query );
		await cut( () => paletteResult( query ) );
		await p.waitForTimeout( 500 );
		await p.keyboard.press( 'Enter' );
		await cut( async () => {
			await ready();
			await closeDetails();
			await imagesLoaded();
		} );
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
	await p.waitForTimeout( 900 );
	// Narrow the list first: it grows as more traits load, and would move the
	// one we want from under the pointer.
	const traitSearch = p.locator( '.cortext-add-trait__popover input[type=search]' );
	const { x: sx, y: sy } = await boxOf( traitSearch );
	await moveTo( sx, sy, 500 );
	// Focus without scrolling: a plain click scrolls the app's main pane.
	await traitSearch.evaluate( ( input ) => input.focus( { preventScroll: true } ) );
	await typeText( 'Recom' );
	const recommendation = p.locator( '.cortext-add-trait__suggestion', { hasText: 'Recommendation' } );
	await p.waitForFunction( () => document.querySelectorAll( '.cortext-add-trait__suggestion' ).length === 1, null, { timeout: 60000 } );
	await p.waitForTimeout( 500 );
	await clickOn( recommendation.first(), 700 );
	await fr().getByText( 'Recommended by' ).first().waitFor( { timeout: 60000 } );
	await p.waitForTimeout( 700 );
	// Its own properties: say why.
	await clickOn( fr().locator( '.cortext-row-detail__property', { hasText: 'Why' } ).first(), 700 );
	await p.waitForTimeout( 400 );
	await typeText( 'Funnier than I remembered.' );
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 1400 );

	// 5. The same document, in both collections.
	mark( 'both' );
	// Typing in the trait picker can scroll the app's main pane, which takes
	// the top bar, and the breadcrumb, off screen.
	await clearSelection();
	await p.evaluate( () => document.querySelectorAll( '*' ).forEach( ( el ) => el.scrollTop && ( el.scrollTop = 0 ) ) );
	await p.waitForTimeout( 300 );
	await clickOn( p.getByRole( 'button', { name: /In 2 collections/ } ).first() );
	await p.waitForTimeout( 1300 );
	await clickOn( p.locator( '.components-popover [role=menuitemradio]', { hasText: /Recommendations?$/ } ).first(), 700 );
	await cut( async () => {
		await p.locator( '.cortext-breadcrumbs', { hasText: 'Recommendations' } ).first().waitFor( { timeout: 120000 } );
		await fr().locator( '.cortext-row-detail__property-label', { hasText: 'Why' } ).first().waitFor( { timeout: 120000 } );
		await closeDetails();
		await imagesLoaded();
	} );
	await p.waitForTimeout( 600 );
	await moveTo( 480, 22, 900 ); // the breadcrumb: Recommendations
	await p.waitForTimeout( 1500 );
	await moveTo( 560, 330, 900 ); // Recommendation first, Book below
	await p.waitForTimeout( 2200 );

	// 6. Into the collection.
	mark( 'collection' );
	await openWithPalette( 'Bookshelf', () =>
		fr().locator( 'a.cortext-relation-ref', { hasText: 'Jane Austen' } ).nth( 1 ).waitFor( { timeout: 120000 } )
	);
	mark( 'table-ready' );
	await clearSelection();
	await scrollCanvas( 330 );
	await moveTo( 560, 470, 900 );
	await p.waitForTimeout( 1600 );

	// 7. The link goes both ways: open the author from the table.
	mark( 'author' );
	await clickOn( fr().locator( 'a.cortext-relation-ref', { hasText: 'Jane Austen' } ).nth( 1 ) );
	// The peek draws its document in an iframe of its own.
	await cut( async () => {
		for ( let i = 0; i < 600; i++ ) {
			for ( const frame of p.frames() ) {
				if ( await frame.getByText( 'Book count' ).first().isVisible().catch( () => false ) ) {
					return;
				}
			}
			await p.waitForTimeout( 200 );
		}
		throw new Error( 'The author peek never showed Book count.' );
	} );
	await p.waitForTimeout( 1200 );
	await moveTo( 980, 450, 900 );
	await p.waitForTimeout( 2200 );
	await clickOn( p.getByRole( 'button', { name: 'Close' } ).last(), 700 );
	await p.waitForTimeout( 1000 );

	// 8. Plan it on a board, by status.
	mark( 'board' );
	await clickOn( fr().getByRole( 'button', { name: 'Layout' } ).first() );
	await p.waitForTimeout( 600 );
	await clickOn( p.getByRole( 'menuitemradio', { name: 'Board' } ), 600 );
	await cut( async () => {
		await fr().locator( 'section.cortext-board__column' ).first().waitFor( { timeout: 120000 } );
		await imagesLoaded();
	} );
	await p.waitForTimeout( 900 );
	await clickOn( fr().getByRole( 'button', { name: 'Board columns' } ).first() );
	await p.waitForTimeout( 600 );
	await clickOn( p.getByRole( 'menuitemradio', { name: 'Status' } ), 600 );
	await cut( async () => {
		await fr().locator( 'section.cortext-board__column' ).filter( { hasText: /^\s*Finished/ } ).first().waitFor( { timeout: 120000 } );
		await imagesLoaded();
	} );
	await p.waitForTimeout( 900 );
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
	await cut( imagesLoaded );
	await p.waitForTimeout( 900 );
	await moveTo( 1240, H - 40, 700 ); // out of the way, also deselects the block
	await p.mouse.click( 1240, H - 40 );
	await scrollCanvas( 470 );
	await p.waitForTimeout( 900 );
	await cut( imagesLoaded );
	await moveTo( 780, 330, 1000 );
	await p.waitForTimeout( 2500 );

	// 10. Bring a Notion export.
	mark( 'import' );
	// Settings opens on Import.
	await clickOn( p.locator( '.cortext-sidebar' ).getByRole( 'button', { name: 'Settings' } ).last() );
	await cut( () => p.getByRole( 'button', { name: 'Upload' } ).waitFor( { timeout: 120000 } ) );
	await p.waitForTimeout( 900 );
	// Upload opens a drop zone; hand it the file as a drop would.
	await clickOn( p.getByRole( 'button', { name: 'Upload' } ) );
	await p.waitForTimeout( 900 );
	await p.locator( 'input[type=file]' ).first().setInputFiles( NOTION_EXPORT );
	await cut( () => p.getByText( 'What should we import?' ).waitFor( { timeout: 120000 } ) );
	await p.waitForTimeout( 800 );
	await clickOn( p.getByRole( 'checkbox' ).first() );
	await p.waitForTimeout( 500 );
	await clickOn( p.getByRole( 'button', { name: /^Import/ } ).last() );
	// A moment of "Importing…", then straight to the result.
	await p.waitForTimeout( 1200 );
	await cut( () => p.getByText( /documents imported/ ).waitFor( { timeout: 180000 } ) );
	await p.waitForTimeout( 1200 );
	await clickOn( p.getByRole( 'button', { name: 'Open' } ).or( p.getByRole( 'link', { name: 'Open' } ) ).first() );
	await cut( async () => {
		await fr().getByText( 'Middlemarch' ).first().waitFor( { timeout: 120000 } );
		await closeDetails();
		await imagesLoaded();
	} );
	await p.waitForTimeout( 900 );
	await moveTo( 700, 420, 1000 );
	await p.waitForTimeout( 2500 );
	mark( 'end' );

	await cdp.send( 'Page.stopScreencast' );
	await b.close();

	// Take the cuts out. The screencast's clock is the wall clock in seconds,
	// as t0 is: time inside a cut collapses to its start, and everything after
	// moves earlier by the cut's length. The frames inside a cut go; the one
	// that ends it, the loaded page, shows from the cut on.
	const cuts = gaps.map( ( [ a, b ] ) => [ a + t0, b + t0 ] );
	const uncut = ( t ) => {
		let removed = 0;
		for ( const [ a, b ] of cuts ) {
			if ( t >= b ) {
				removed += b - a;
			} else if ( t > a ) {
				return a - removed;
			}
		}
		return t - removed;
	};
	const kept = frames.filter( ( f ) => ! cuts.some( ( [ a, b ] ) => f.ts > a && f.ts < b ) );
	frames.splice( 0, frames.length, ...kept.map( ( f ) => ( { ...f, ts: uncut( f.ts ) } ) ) );
	events.forEach( ( e ) => e.t !== undefined && ( e.t = uncut( e.t + t0 ) - t0 ) );
	marks.forEach( ( m ) => ( m.t = uncut( m.t + t0 ) - t0 ) );
	console.log( 'cut', cuts.reduce( ( sum, [ a, b ] ) => sum + b - a, 0 ).toFixed( 1 ), 's of loading in', cuts.length, 'cuts' );

	// Frames arrive only when something changes; give each one the time until the next.
	const start = frames[ 0 ].ts;
	const lines = [];
	// The page is often still at the end, so the last frame holds until the end mark.
	const endAt = marks.find( ( m ) => m.name === 'end' ).t + t0;
	frames.forEach( ( f, i ) => {
		const next = i + 1 < frames.length ? frames[ i + 1 ].ts : Math.max( f.ts + 0.5, endAt );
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
	const duration = Math.max( frames.at( -1 ).ts + 0.5, endAt ) - start;
	const byName = Object.fromEntries( marks.map( ( m ) => [ m.name, +Math.min( m.t + shift, duration ).toFixed( 3 ) ] ) );
	fs.writeFileSync( path.join( OUT, 'marks.json' ), JSON.stringify( byName, null, 1 ) );
	console.log( 'frames', frames.length, 'duration', ( frames.at( -1 ).ts - start ).toFixed( 1 ), 'marks', JSON.stringify( marks.map( ( m ) => [ m.name, +( m.t + shift ).toFixed( 2 ) ] ) ) );
} )();
