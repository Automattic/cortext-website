/**
 * The homepage story: scrolling plays a recording of Cortext, and clicking it
 * opens a real copy of Cortext, running in the visitor's browser through
 * WordPress Playground, at the same step.
 *
 * The videos, posters and step timings come from scripts/record-story, which
 * lists them in story-manifest.json. Their names carry a hash of their
 * contents, so a new recording never meets an old copy in a cache.
 */

import { count } from './counts.js';

const root = document.querySelector( '.cortext-story' );

if ( root ) {
	const videoBase = root.dataset.video;
	const video = root.querySelector( 'video' );
	const frame = root.querySelector( '.cortext-story__frame' );
	const iframe = root.querySelector( 'iframe' );
	const caption = root.querySelector( '.cortext-story__caption' );
	const status = root.querySelector( '.cortext-story__live small' );
	const bar = root.querySelector( '.cortext-story__progress i' );
	const arrow = root.querySelector( '.cortext-story__try' );
	const steps = [ ...root.querySelectorAll( '.cortext-story__step' ) ];
	const liveBox = root.querySelector( '.cortext-story__live' );
	const back = root.querySelector( '.cortext-story__back' );
	// The overlay's controls stay out of reach until they show: "Open your own
	// copy" on the last step, while starting and if that fails, "Back to the
	// tour" once live.
	const syncInert = () => {
		liveBox.inert = ! root.matches( '.is-final, .is-starting, .is-failed' );
		back.inert = ! root.classList.contains( 'is-live' );
	};
	syncInert();
	new MutationObserver( syncInert ).observe( root, { attributeFilter: [ 'class' ] } );
	// Each step's text sits in one block that stays mid-screen while its step plays.
	for ( const step of steps ) {
		if ( ! step.classList.contains( 'cortext-story__lead' ) ) {
			const text = document.createElement( 'div' );
			text.className = 'cortext-story__step-text';
			text.append( ...step.childNodes );
			step.append( text );
		}
	}
	const reduceMotion = matchMedia( '(prefers-reduced-motion: reduce)' );

	const phone = innerWidth < 600;

	// The manifest's own name can't change, so ask for this theme version's copy.
	const version = new URL( import.meta.url ).searchParams.get( 'ver' ) ?? '';
	const manifest = fetch( `${ videoBase }story-manifest.json?ver=${ version }` ).then( ( response ) => response.json() );

	// The first frame shows as soon as its name is known, while the recording downloads.
	manifest.then( ( { posters } ) => ( video.poster = videoBase + ( phone ? posters.small : posters.large ) ) );
	const loader = document.createElement( 'div' );
	loader.className = 'cortext-story__loader';
	loader.setAttribute( 'role', 'status' );
	// The Cortext mark, with a ring that fills as the recording downloads.
	const icon = videoBase.replace( /video\/$/, 'images/icon-dark.png' );
	loader.innerHTML =
		'<span class="cortext-story__loader-mark">' +
		'<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle class="cortext-story__loader-ring" cx="50" cy="50" r="46" pathLength="100" /></svg>' +
		`<img src="${ icon }" alt="" width="56" height="56" />` +
		'</span><span class="cortext-story__loader-label">Loading the tour…</span>';
	frame.append( loader );
	const loaderLabel = loader.querySelector( '.cortext-story__loader-label' );
	const loaderRing = loader.querySelector( '.cortext-story__loader-ring' );

	// Scrubbing needs the whole video anyway, and playing it from memory lets
	// it seek on any server, even one that ignores byte ranges.
	const size = phone ? 960 : innerWidth * devicePixelRatio >= 1600 ? 1600 : 1280;
	const videoUrl = manifest.then( ( { videos } ) => videoBase + videos[ size ] );
	const download = async () => {
		const response = await fetch( await videoUrl );
		const total = Number( response.headers.get( 'content-length' ) ) || 0;
		if ( ! response.body || ! total ) {
			return response.blob();
		}
		const reader = response.body.getReader();
		const chunks = [];
		let received = 0;
		for ( ;; ) {
			const { done, value } = await reader.read();
			if ( done ) {
				break;
			}
			chunks.push( value );
			received += value.length;
			const percent = Math.round( ( received / total ) * 100 );
			loaderRing.style.strokeDashoffset = 100 - percent;
			loaderLabel.textContent = `Loading the tour… ${ percent }%`;
		}
		return new Blob( chunks, { type: 'video/mp4' } );
	};
	const load = () => {
		root.classList.add( 'is-loading' );
		download()
			.then( ( blob ) => ( video.src = URL.createObjectURL( blob ) ) )
			.catch( async () => ( video.src = await videoUrl ) );
	};
	// On phones the recording is most of the page's weight and the frame already
	// shows on the first screen, so it waits for the first scroll or tap, which
	// is when the tour starts to play. The poster shows meanwhile.
	if ( phone ) {
		const start = () => {
			removeEventListener( 'scroll', start );
			frame.removeEventListener( 'pointerdown', start );
			load();
		};
		addEventListener( 'scroll', start, { passive: true } );
		frame.addEventListener( 'pointerdown', start );
	} else {
		load();
	}
	video.addEventListener(
		'loadeddata',
		() => {
			root.classList.remove( 'is-loading' );
		},
		{ once: true }
	);

	// Over the frame: where clicking takes you from the current step.
	const hint = document.createElement( 'div' );
	hint.className = 'cortext-story__hint';
	hint.setAttribute( 'aria-hidden', 'true' );
	hint.innerHTML =
		'<svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 6v13l3.5-3.3 2.2 5.1 2.3-1-2.2-5h4.9z" fill="currentColor" stroke="#181e2a" stroke-width="1.2" stroke-linejoin="round"/><path d="M4.5 4.5 3 3M8 3V1M4 8H2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span></span>';
	frame.append( hint );

	// Until someone scrolls, say that scrolling is how the tour plays.
	const cue = document.createElement( 'div' );
	cue.className = 'cortext-story__scroll';
	cue.setAttribute( 'aria-hidden', 'true' );
	cue.innerHTML = '<span>Scroll to play the tour</span><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
	root.append( cue );
	const hideCue = () => {
		if ( scrollY > 80 ) {
			root.classList.add( 'has-scrolled' );
			removeEventListener( 'scroll', hideCue );
		}
	};
	addEventListener( 'scroll', hideCue, { passive: true } );

	// Step timings come from the recording, so a new one needs no edits here.
	manifest.then( ( { steps: timings } ) => {
		const end = timings.at( -1 ).t1;
		for ( const step of steps ) {
			// The intro holds the opening frame; the final step, the last one.
			const at = step.hasAttribute( 'data-final' ) ? end : 0;
			const timing = timings.find( ( t ) => t.id === step.dataset.id ) ?? { t0: at, t1: at };
			step.dataset.t0 = timing.t0;
			step.dataset.t1 = timing.t1;
		}
	} );

	// The step the demo was opened from when it couldn't start.
	let failedStep;

	// The step crossing the middle of the screen picks the moment of the video.
	const targetTime = () => {
		const middle = innerHeight * 0.5;
		for ( const step of steps ) {
			if ( step.dataset.t0 === undefined ) {
				return 0;
			}
			const box = step.getBoundingClientRect();
			// Not there yet: hold this step's first frame.
			if ( box.top > middle ) {
				return +step.dataset.t0;
			}
			if ( middle >= box.top && middle < box.bottom ) {
				if ( ! step.classList.contains( 'is-active' ) ) {
					// Scrolling on from where the demo couldn't start goes back to the tour.
					if ( failedStep === steps.find( ( s ) => s.classList.contains( 'is-active' ) ) ) {
						root.classList.remove( 'is-failed' );
					}
					steps.forEach( ( s ) => s.classList.toggle( 'is-active', s === step ) );
					// How far down the story people get.
					count( 'cortext-website-story', step.dataset.id || 'final' );
					hint.lastChild.textContent = ( destinations[ step.dataset.id ] ?? destinations.grid ).label;
					// The intro already shows above the recording on phones.
					const lead = step.classList.contains( 'cortext-story__lead' );
					const tourSteps = steps.filter( ( s ) => ! s.classList.contains( 'cortext-story__lead' ) );
					const position = `<span class="cortext-story__count">${ tourSteps.indexOf( step ) + 1 } of ${ tourSteps.length }</span>`;
					caption.innerHTML = lead ? '' : position + step.innerHTML;
					caption.classList.remove( 'is-in' );
					requestAnimationFrame( () => caption.classList.add( 'is-in' ) );
					root.classList.toggle( 'is-final', step.hasAttribute( 'data-final' ) );
				}
				const progress = ( middle - box.top ) / box.height;
				return +step.dataset.t0 + progress * ( step.dataset.t1 - step.dataset.t0 );
			}
		}
		return +steps.at( -1 ).dataset.t1;
	};

	// Seek only once the previous seek is done, easing toward the target, so a
	// fast scroll doesn't queue up dozens of seeks.
	let shown = 0;
	let seeking = false;
	video.addEventListener( 'seeked', () => ( seeking = false ) );
	// The arrow shows as soon as there is something to click. A click before
	// the real thing has loaded waits for it behind "Starting…".
	video.addEventListener( 'loadeddata', () => root.classList.add( 'is-ready' ), { once: true } );
	const tick = () => {
		const target = targetTime();
		if ( ! seeking && video.readyState >= 2 ) {
			const next = reduceMotion.matches ? target : shown + ( target - shown ) * 0.35;
			if ( Math.abs( next - video.currentTime ) > 1 / 60 ) {
				seeking = true;
				video.currentTime = shown = next;
			}
		}
		requestAnimationFrame( tick );
	};
	requestAnimationFrame( tick );

	// The arrow sways with the scroll, pointing at the frame.
	addEventListener(
		'scroll',
		() => {
			const k = scrollY / 140;
			// Gentle, and only downward, so the arrow never rises under the header.
			arrow.style.setProperty( '--sway', `${ Math.sin( k ) * 4 }deg` );
			arrow.style.setProperty( '--bob', `${ ( 1 - Math.cos( k * 0.8 ) ) * 4 }px` );
		},
		{ passive: true }
	);

	// Draw the app at the recording's size and scale it into the frame, so the
	// switch from the video to the real thing keeps the same scale.
	new ResizeObserver( () => {
		iframe.style.transform = `scale(${ frame.clientWidth / 1280 })`;
	} ).observe( frame );

	// The real thing, saved in the visitor's browser.
	const SITE = 'cortext-website-story/v1';
	// The folder with the saved copy. An update writes the new copy to the other
	// folder and only then names it here, so stopping halfway leaves the old one.
	const FOLDERS = [ SITE, 'cortext-website-story/v2' ];
	const FOLDER = `${ SITE }/folder`;
	const live = {};
	let booting = null;

	// Progress while it loads. Each stage is real (Playground reports when it
	// connects and when each setup step ends); the bar eases toward the end
	// of the current stage meanwhile, so it never looks stuck.
	const progress = { shown: 0, target: 0, caption: '' };
	const stage = ( caption, target ) => {
		progress.caption = caption;
		progress.target = target;
		if ( root.classList.contains( 'is-starting' ) ) {
			status.textContent = caption;
		}
	};
	const animateProgress = () => {
		progress.shown += ( progress.target - progress.shown ) * 0.04;
		bar.style.transform = `scaleX(${ progress.shown / 100 })`;
		requestAnimationFrame( animateProgress );
	};
	requestAnimationFrame( animateProgress );

	// Holds the copy until the page closes, so another tab can't move it to a
	// new folder while this one still saves to the old one. Alone, the page gets
	// a function to call once it's done updating. Otherwise it gets null, after
	// waiting for any update in another tab to end.
	const holdCopy = async () => {
		const hold = ( options ) =>
			new Promise( ( resolve, reject ) => {
				navigator.locks
					.request( SITE, options, ( lock ) => lock && new Promise( ( release ) => resolve( release ) ) )
					.then( () => resolve( null ), reject );
			} );
		const release = await hold( { ifAvailable: true } );
		const shared = hold( { mode: 'shared' } );
		if ( ! release ) {
			await shared;
		}
		return release;
	};

	// Empties a folder without reading it: Playground deletes the saved folder
	// along with the empty one that stands for it.
	const deleteCopy = async ( client, folder ) => {
		const [ parent, name ] = folder.split( '/' );
		const mountpoint = '/tmp/copies';
		await client.mkdirTree( `${ mountpoint }/${ name }` );
		await client.mountOpfs( { device: { type: 'opfs', path: parent }, mountpoint, initialSyncDirection: 'memfs-to-opfs' } );
		await client.rmdir( `${ mountpoint }/${ name }`, { recursive: true } );
		await client.unmountOpfs( mountpoint );
	};

	// Puts the latest Cortext in the saved copy, which is open from `folder`, and
	// returns the client to use. If anything fails, the copy stays as it was.
	const updateCopy = async ( { client, folder, latest, installPlugin, reopen } ) => {
		let detached = false;
		try {
			const plugin = await latest;
			const { text: outdated } = await client.run( {
				code: `<?php require '/wordpress/wp-load.php';
					echo defined( 'CORTEXT_VERSION' )
						&& version_compare( CORTEXT_VERSION, getenv( 'LATEST' ), '<' )
						&& is_wp_version_compatible( getenv( 'WP_NEEDED' ) )
						&& is_php_version_compatible( getenv( 'PHP_NEEDED' ) ) ? 'yes' : 'no';`,
				env: { LATEST: plugin.version, WP_NEEDED: plugin.requires || '', PHP_NEEDED: plugin.requires_php || '' },
			} );
			if ( outdated !== 'yes' ) {
				return client;
			}
			stage( 'Updating Cortext…', 92 );
			const download = await fetch( plugin.download_link, { signal: AbortSignal.timeout( 30000 ) } );
			if ( ! download.ok ) {
				return client;
			}
			const zip = new File( [ await download.blob() ], 'cortext.zip' );
			// From here on, changes stay in memory until they reach the new folder.
			await client.unmountOpfs( '/wordpress' );
			detached = true;
			await installPlugin( client, { pluginData: zip, options: { activate: false } } );
			// Loading WordPress also runs Cortext's own upgrade steps.
			const { text: version } = await client.run( { code: `<?php require '/wordpress/wp-load.php'; echo CORTEXT_VERSION;` } );
			if ( version !== plugin.version ) {
				throw new Error( `Cortext is at ${ version }, not ${ plugin.version }` );
			}
			const next = FOLDERS.find( ( name ) => name !== folder );
			await deleteCopy( client, next );
			await client.mountOpfs( { device: { type: 'opfs', path: next }, mountpoint: '/wordpress', initialSyncDirection: 'memfs-to-opfs' } );
			await client.flushOpfs( '/wordpress' );
			localStorage.setItem( FOLDER, next );
			await deleteCopy( client, folder ).catch( () => {} );
			return client;
		} catch {
			return detached ? reopen() : client;
		}
	};

	const boot = async () => {
		const isSaved = () => localStorage.getItem( SITE ) === 'saved';
		let saved = isSaved();
		stage( saved ? 'Opening your copy…' : 'Downloading WordPress…', saved ? 80 : 45 );
		const playground = await import( 'https://playground.wordpress.net/client/index.js' );
		const doneUpdating = await holdCopy();
		// Another tab may have saved it while this one waited.
		saved = isSaved();
		// Asked while the copy opens, so checking for a new version adds no wait.
		const latest = saved
			? fetch( 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request[slug]=cortext', { signal: AbortSignal.timeout( 5000 ) } ).then( ( response ) => response.json() )
			: null;
		latest?.catch( () => {} );
		const folder = ( saved && localStorage.getItem( FOLDER ) ) || SITE;
		const mount = {
			device: { type: 'opfs', path: folder },
			mountpoint: '/wordpress',
			initialSyncDirection: saved ? 'opfs-to-memfs' : 'memfs-to-opfs',
		};
		// Cortext's own usage statistics stay off in the demo, so throwaway
		// copies never count as installs.
		const constants = { CORTEXT_USAGE_SHARING: false };
		const start = () => playground.startPlaygroundWeb( {
			iframe,
			remoteUrl: 'https://playground.wordpress.net/remote.html',
			blueprint: saved
				? { constants, landingPage: '/wp-admin/admin.php?page=cortext', login: true }
				: {
						preferredVersions: { php: '8.3', wp: 'latest' },
						constants,
						features: { networking: true },
						extraLibraries: [ 'wp-cli' ],
						landingPage: '/wp-admin/admin.php?page=cortext',
						login: true,
						steps: [
							{ step: 'installPlugin', pluginData: { resource: 'wordpress.org/plugins', slug: 'cortext' }, options: { activate: true } },
							{ step: 'wp-cli', command: 'wp cortext seed' },
						],
				  },
			shouldInstallWordPress: ! saved,
			mounts: saved ? [ mount ] : [],
			onClientConnected: () => ! saved && stage( 'Installing Cortext and its sample library…', 92 ),
		} );
		let client;
		try {
			client = await start();
			await client.isReady();
			if ( ! saved ) {
				await client.mountOpfs( mount );
				localStorage.setItem( SITE, 'saved' );
			} else if ( doneUpdating ) {
				client = await updateCopy( { client, folder, latest, installPlugin: playground.installPlugin, reopen: start } );
			}
		} finally {
			doneUpdating?.();
		}
		// No tour, no inspector, and the document each step continues in.
		const result = await client.run( {
			code: `<?php require '/wordpress/wp-load.php';
				global $wpdb;
				$user = get_user_by( 'login', 'admin' );
				update_user_meta( $user->ID, 'cortext_tour', array( 'off' => true, 'done' => array() ) );
				$key = $wpdb->get_blog_prefix() . 'persisted_preferences';
				$prefs = get_user_meta( $user->ID, $key, true ) ?: array();
				$prefs['cortext'] = array_merge( $prefs['cortext'] ?? array(), array( 'isComplementaryAreaVisible' => false ) );
				$prefs['_modified'] = gmdate( 'c' );
				update_user_meta( $user->ID, $key, $prefs );
				$path = function ( $title ) {
					$p = get_posts( array( 'post_type' => 'crtxt_document', 'title' => $title, 'post_status' => 'any', 'numberposts' => 1 ) );
					return $p ? $p[0]->post_name . '-' . $p[0]->ID : '';
				};
				echo wp_json_encode( array( 'book' => $path( 'Pride and Prejudice' ), 'shelf' => $path( 'Bookshelf' ), 'author' => $path( 'Jane Austen' ) ) );`,
		} );
		live.client = client;
		live.paths = JSON.parse( result.text );
		stage( 'Ready. Runs in your browser, saved there.', 95 );
	};

	// Shows Bookshelf as a table, a board or a grid, to match the step.
	const setShelfLayout = ( type ) =>
		live.client.run( {
			code: `<?php require '/wordpress/wp-load.php';
				$p = get_posts( array( 'post_type' => 'crtxt_document', 'title' => 'Bookshelf', 'post_status' => 'any', 'numberposts' => 1 ) );
				if ( ! $p ) { return; }
				$blocks = parse_blocks( $p[0]->post_content );
				$walk = function ( &$blocks ) use ( &$walk ) {
					foreach ( $blocks as &$block ) {
						if ( 'cortext/data-view' === $block['blockName'] ) {
							$view = $block['attrs']['view'];
							$layout = (array) ( $view['layoutByType']['${ type }'] ?? array() );
							if ( 'board' === '${ type }' ) {
								// Columns by Status, as in the recording.
								foreach ( $view['fields'] ?? array() as $key ) {
									$field_id = (int) str_replace( 'field-', '', $key );
									if ( $field_id && 'Status' === get_post_field( 'post_title', $field_id ) ) {
										$layout['groupField'] = 'field-' . $field_id;
									}
								}
							}
							// The active layout lives in both places, as the app saves it.
							$view['type'] = '${ type }';
							$view['layout'] = $layout;
							$view['layoutByType']['${ type }'] = $layout;
							$block['attrs']['view'] = $view;
							return true;
						}
						if ( ! empty( $block['innerBlocks'] ) && $walk( $block['innerBlocks'] ) ) { return true; }
					}
					return false;
				};
				$walk( $blocks );
				wp_update_post( wp_slash( array( 'ID' => $p[0]->ID, 'post_content' => serialize_blocks( $blocks ) ) ) );`,
		} );

	// Where each step continues in the real app, how Bookshelf shows, and what
	// the hint over the frame says.
	const destinations = {
		intro: { name: 'Pride and Prejudice', label: 'Open this book', path: () => live.paths.book },
		page: { name: 'Pride and Prejudice', label: 'Open this book', path: () => live.paths.book },
		fields: { name: 'Pride and Prejudice', label: 'Open this book', path: () => live.paths.book },
		mention: { name: 'Pride and Prejudice', label: 'Open this book', path: () => live.paths.book },
		trait: { name: 'Pride and Prejudice', label: 'Open this book', path: () => live.paths.book },
		collection: { name: 'Bookshelf', label: 'Try the table', path: () => live.paths.shelf, layout: 'table' },
		author: { name: 'Jane Austen', label: 'Open Jane Austen', path: () => live.paths.author },
		board: { name: 'Bookshelf', label: 'Try the board', path: () => live.paths.shelf, layout: 'board' },
		grid: { name: 'Bookshelf', label: 'Try the grid', path: () => live.paths.shelf, layout: 'grid' },
		// Bring your own export.
		import: { name: 'Import', label: 'Import your Notion', path: () => 'settings/import' },
	};

	// Where focus goes back to when the demo closes: the button that opened
	// it from elsewhere on the page, or the recording.
	let opener = null;

	const openLive = async ( from = null, at = null ) => {
		if ( root.classList.contains( 'is-live' ) || root.classList.contains( 'is-starting' ) ) {
			return;
		}
		opener = from;
		const step = at ?? steps.find( ( s ) => s.classList.contains( 'is-active' ) );
		count( 'cortext-website-demo', 'try' );
		root.classList.remove( 'is-failed' );
		root.classList.add( 'is-starting' );
		booting ??= boot();
		status.textContent = progress.caption;
		try {
			await booting;
			// Escape while it was starting.
			if ( ! root.classList.contains( 'is-starting' ) ) {
				return;
			}
		} catch {
			count( 'cortext-website-demo', 'failed' );
			booting = null;
			// Escape while it was starting.
			if ( ! root.classList.contains( 'is-starting' ) ) {
				return;
			}
			failedStep = step;
			root.classList.replace( 'is-starting', 'is-failed' );
			status.textContent = "Couldn't start Cortext here. Try again, or use the demo.";
			return;
		}
		count( 'cortext-website-demo', 'opened' );
		const destination = destinations[ step?.dataset.id ] ?? destinations.grid;
		// Not in the sample content yet: Cortext opens on its home.
		stage( destination.path() ? `Opening ${ destination.name }…` : 'Opening Cortext…', 100 );
		const path = destination.path();
		const url = '/wp-admin/admin.php?page=cortext' + ( path ? '&p=/' + path : '' );
		if ( destination.layout ) {
			await setShelfLayout( destination.layout );
		}
		// The first time Cortext opens the board it saves it back without its
		// grouping. Wait for that save, then set it again and reload.
		const fixBoard = 'board' === destination.layout && ! live.boardSet;
		const shelfModified = () =>
			live.client
				.run( { code: `<?php require '/wordpress/wp-load.php'; echo get_post_field( 'post_modified_gmt', ${ parseInt( String( live.paths.shelf ).split( '-' ).pop(), 10 ) || 0 } );` } )
				.then( ( result ) => result.text );
		const before = fixBoard ? await shelfModified() : '';
		await live.client.goTo( url );
		if ( fixBoard ) {
			live.boardSet = true;
			for ( let i = 0; i < 20 && ( await shelfModified() ) === before; i++ ) {
				await new Promise( ( resolve ) => setTimeout( resolve, 500 ) );
			}
			await setShelfLayout( 'board' );
			await live.client.goTo( '/wp-admin/' );
			await live.client.goTo( url );
		}
		live.step = step;
		root.classList.remove( 'is-starting' );
		root.classList.add( 'is-live' );
		iframe.tabIndex = 0;
		iframe.focus();
	};

	// Back to the recording. The copy stays loaded, so trying again is quick.
	// Starting keeps going in the background, so trying again is quick.
	const closeLive = () => {
		if ( ! root.matches( '.is-live, .is-starting, .is-failed' ) ) {
			return;
		}
		root.classList.remove( 'is-live', 'is-starting', 'is-failed' );
		iframe.tabIndex = -1;
		const box = opener?.getBoundingClientRect();
		const onScreen = box && box.bottom > 0 && box.top < innerHeight;
		( onScreen ? opener : video ).focus( { preventScroll: true } );
		opener = null;
	};
	back.addEventListener( 'click', () => closeLive() );
	addEventListener( 'keydown', ( event ) => event.key === 'Escape' && closeLive() );
	// Scrolling on to another step goes back to the tour too.
	addEventListener(
		'scroll',
		() => {
			const active = steps.find( ( s ) => s.classList.contains( 'is-active' ) );
			if ( live.step && active && active !== live.step ) {
				closeLive();
			}
		},
		{ passive: true }
	);

	// The same demo in its own tab, for anyone who prefers that.
	const playgroundUrl = document.querySelector( '.cortext-try-demo a' )?.href;
	if ( playgroundUrl ) {
		const elsewhere = document.createElement( 'a' );
		elsewhere.className = 'cortext-story__elsewhere';
		elsewhere.href = playgroundUrl;
		elsewhere.target = '_blank';
		elsewhere.rel = 'noopener noreferrer';
		elsewhere.textContent = 'Or open it in a new tab';
		liveBox.firstElementChild.append( elsewhere );
	}

	// Like the other demo buttons, these open Playground in a new tab where the
	// screen is too narrow for the app inside the frame.
	const wide = matchMedia( '(min-width: 900px)' );
	const openDemo = () => {
		if ( wide.matches || ! playgroundUrl ) {
			openLive();
			return;
		}
		count( 'cortext-website-click', 'playground' );
		open( playgroundUrl, '_blank', 'noopener' );
	};
	root.querySelector( '.cortext-story__live button' ).addEventListener( 'click', openDemo );
	root.querySelector( '.cortext-story__try-button' )?.addEventListener( 'click', openDemo );
	video.addEventListener( 'click', () => openLive() );
	// The demo buttons in the header and at the bottom open it here, at the top
	// of the tour, where it starts on the opening book.
	const tryFromTop = ( from ) => {
		scrollTo( { top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' } );
		// The steps on the way up aren't someone scrolling on from the first one.
		steps.forEach( ( s ) => s.classList.remove( 'is-active' ) );
		openLive( from, steps[ 0 ] );
	};
	document.addEventListener( 'cortext-website:try', ( event ) => {
		event.preventDefault();
		tryFromTop( event.detail.opener );
	} );
	if ( location.hash === '#try' ) {
		history.replaceState( null, '', location.pathname + location.search );
		tryFromTop( null );
	}
	video.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Enter' || event.key === ' ' ) {
			event.preventDefault();
			openLive();
		}
	} );

	// Boot in the background once the page is idle, so the real thing is ready
	// by the time someone reaches it. Not on small screens or with data saver.
	if ( matchMedia( '(min-width: 900px)' ).matches && ! navigator.connection?.saveData ) {
		const whenIdle = ( fn ) => ( window.requestIdleCallback ? requestIdleCallback( fn, { timeout: 2000 } ) : setTimeout( fn, 500 ) );
		const start = () => whenIdle( () => ( booting ??= boot() ) );
		if ( document.readyState === 'complete' ) {
			start();
		} else {
			addEventListener( 'load', start );
		}
	}
}
