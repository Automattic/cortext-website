/**
 * The homepage story: scrolling plays a recording of Cortext, and clicking it
 * opens a real copy of Cortext, running in the visitor's browser through
 * WordPress Playground, at the same step.
 *
 * The videos and their step timings come from scripts/record-story.
 */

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
	const reduceMotion = matchMedia( '(prefers-reduced-motion: reduce)' );

	// Scrubbing needs the whole video anyway, and playing it from memory lets
	// it seek on any server, even one that ignores byte ranges.
	const videoUrl = `${ videoBase }story-${ innerWidth * devicePixelRatio >= 1600 ? 1600 : 1280 }.mp4`;
	fetch( videoUrl )
		.then( ( response ) => response.blob() )
		.then( ( blob ) => ( video.src = URL.createObjectURL( blob ) ) )
		.catch( () => ( video.src = videoUrl ) );

	// Step timings come from the recording, so a new one needs no edits here.
	fetch( `${ videoBase }story-timings.json` )
		.then( ( response ) => response.json() )
		.then( ( timings ) => {
			const end = timings.at( -1 ).t1;
			for ( const step of steps ) {
				// The intro holds the opening frame; the final step, the last one.
				const at = step.hasAttribute( 'data-final' ) ? end : 0;
				const timing = timings.find( ( t ) => t.id === step.dataset.id ) ?? { t0: at, t1: at };
				step.dataset.t0 = timing.t0;
				step.dataset.t1 = timing.t1;
			}
		} );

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
					steps.forEach( ( s ) => s.classList.toggle( 'is-active', s === step ) );
					// The intro already shows above the recording on phones.
					caption.innerHTML = step.classList.contains( 'cortext-story__lead' ) ? '' : step.innerHTML;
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
			arrow.style.setProperty( '--sway', `${ Math.sin( k ) * 7 }deg` );
			arrow.style.setProperty( '--bob', `${ Math.cos( k * 0.8 ) * 10 }px` );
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

	const boot = async () => {
		const saved = localStorage.getItem( SITE ) === 'saved';
		stage( saved ? 'Opening your copy…' : 'Downloading WordPress…', saved ? 80 : 45 );
		const playground = await import( 'https://playground.wordpress.net/client/index.js' );
		const mount = {
			device: { type: 'opfs', path: SITE },
			mountpoint: '/wordpress',
			initialSyncDirection: saved ? 'opfs-to-memfs' : 'memfs-to-opfs',
		};
		const client = await playground.startPlaygroundWeb( {
			iframe,
			remoteUrl: 'https://playground.wordpress.net/remote.html',
			blueprint: saved
				? { landingPage: '/wp-admin/admin.php?page=cortext', login: true }
				: {
						preferredVersions: { php: '8.3', wp: 'latest' },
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
		await client.isReady();
		if ( ! saved ) {
			await client.mountOpfs( mount );
			localStorage.setItem( SITE, 'saved' );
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

	// Where each step continues in the real app, and how Bookshelf shows.
	const destinations = {
		intro: { name: 'Pride and Prejudice', path: () => live.paths.book },
		page: { name: 'Pride and Prejudice', path: () => live.paths.book },
		fields: { name: 'Pride and Prejudice', path: () => live.paths.book },
		mention: { name: 'Pride and Prejudice', path: () => live.paths.book },
		trait: { name: 'Pride and Prejudice', path: () => live.paths.book },
		collection: { name: 'Bookshelf', path: () => live.paths.shelf, layout: 'table' },
		author: { name: 'Jane Austen', path: () => live.paths.author },
		board: { name: 'Bookshelf', path: () => live.paths.shelf, layout: 'board' },
		grid: { name: 'Bookshelf', path: () => live.paths.shelf, layout: 'grid' },
		// Bring your own export.
		import: { name: 'Import', path: () => 'settings/import' },
	};

	const openLive = async () => {
		if ( root.classList.contains( 'is-live' ) || root.classList.contains( 'is-starting' ) ) {
			return;
		}
		const step = steps.find( ( s ) => s.classList.contains( 'is-active' ) );
		root.classList.add( 'is-starting' );
		booting ??= boot();
		status.textContent = progress.caption;
		await booting;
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
	const closeLive = () => {
		if ( ! root.classList.contains( 'is-live' ) ) {
			return;
		}
		root.classList.remove( 'is-live' );
		iframe.tabIndex = -1;
		video.focus( { preventScroll: true } );
	};
	root.querySelector( '.cortext-story__back' ).addEventListener( 'click', closeLive );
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

	root.querySelector( '.cortext-story__live button' ).addEventListener( 'click', ( event ) => {
		event.stopPropagation();
		openLive();
	} );
	video.addEventListener( 'click', openLive );
	root.querySelector( '.cortext-story__try-button' )?.addEventListener( 'click', openLive );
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
