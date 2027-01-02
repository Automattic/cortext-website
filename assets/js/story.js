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
	const arrow = root.querySelector( '.cortext-story__try' );
	const steps = [ ...root.querySelectorAll( '.cortext-story__step' ) ];
	const liveBox = root.querySelector( '.cortext-story__live' );
	const back = root.querySelector( '.cortext-story__back' );
	// "Open your own copy", also to try again when it couldn't start.
	const retry = liveBox.querySelector( 'button' );
	const inBrowser = status.textContent;
	const idleStatus = () => ( wide.matches ? inBrowser : 'Opens in a new tab. No account.' );
	// The overlay's controls stay out of reach until they show: on the last
	// step, while the demo starts and if that fails. Once live, only "Back to
	// the tour" does.
	const syncInert = () => {
		liveBox.inert = ! root.matches( '.is-final, .is-starting, .is-failed' );
		back.inert = ! root.classList.contains( 'is-live' );
	};
	syncInert();
	new MutationObserver( syncInert ).observe( root, { attributeFilter: [ 'class' ] } );
	// Each step's text sits in one block that stays mid-screen while its step plays.
	const tourSteps = steps.filter( ( step ) => ! step.classList.contains( 'cortext-story__lead' ) );
	tourSteps.forEach( ( step, index ) => {
		const position = document.createElement( 'span' );
		position.className = 'cortext-story__count';
		position.textContent = `${ index + 1 } of ${ tourSteps.length }`;
		const text = document.createElement( 'div' );
		text.className = 'cortext-story__step-text';
		text.append( position, ...step.childNodes );
		step.append( text );
	} );
	const reduceMotion = matchMedia( '(prefers-reduced-motion: reduce)' );

	const phone = innerWidth < 600;
	// The app only fits inside the frame on wide screens. On the others, the
	// demo opens in a new tab.
	const wide = matchMedia( '(min-width: 900px)' );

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

	// Phones say it above the recording instead, and again under the first
	// step's text, with a bar that fills as the tour goes by.
	const arrowDown = '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="M12 4v15M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
	const how = document.createElement( 'div' );
	how.className = 'cortext-story__how';
	how.setAttribute( 'aria-hidden', 'true' );
	how.innerHTML = `${ arrowDown }<span>Scroll to play the tour</span>`;
	frame.before( how );
	const more = document.createElement( 'div' );
	more.className = 'cortext-story__more';
	more.innerHTML = `${ arrowDown }<span>Keep scrolling</span>`;
	const bar = document.createElement( 'div' );
	bar.className = 'cortext-story__bar';
	bar.setAttribute( 'aria-hidden', 'true' );
	bar.append( document.createElement( 'i' ) );
	frame.after( bar );
	const captionText = ( step ) => step.innerHTML + ( step === tourSteps[ 0 ] ? more.outerHTML : '' );
	// Full once the last step, where the recording ends, comes up.
	const fillBar = () => {
		const start = tourSteps[ 0 ].getBoundingClientRect().top;
		const length = tourSteps.at( -1 ).getBoundingClientRect().top - start;
		const progress = Math.min( Math.max( ( innerHeight / 2 - start ) / length, 0 ), 1 );
		bar.firstChild.style.transform = `scaleX(${ progress.toFixed( 4 ) })`;
	};

	// On phones the frame is taller than the recording and shows part of its
	// width. This is where it looks in each step: from how many seconds into the
	// step, and the center of what matters, across the recording (0 to 1).
	const LOOK = {
		page: [ [ 0, 0.456 ] ],
		fields: [ [ 0.5, 0.342 ], [ 4.7, 0.456 ] ],
		mention: [ [ 0.5, 0.342 ], [ 3.8, 0.444 ], [ 7.3, 0.569 ] ],
		trait: [ [ 0.5, 0.405 ], [ 22.8, 0.488 ] ],
		collection: [ [ 0.6, 0.334 ], [ 2.4, 0.288 ], [ 4.6, 0.694 ] ],
		author: [ [ 0.5, 0.225 ], [ 1.6, 0.649 ] ],
		board: [ [ 0.2, 0.741 ], [ 7.2, 0.525 ], [ 14.5, 0.625 ] ],
		grid: [ [ 0.5, 0.688 ], [ 3, 0.498 ], [ 10.4, 0.609 ] ],
		import: [ [ 0.6, 0.589 ], [ 2.8, 0.327 ], [ 6.9, 0.538 ], [ 8, 0.327 ], [ 13.8, 0.609 ] ],
	};
	const PAN_SECONDS = 0.6;
	let look = [];
	manifest.then( ( { steps: timings } ) => {
		look = timings.flatMap( ( { id, t0 } ) => ( LOOK[ id ] ?? [] ).map( ( [ after, center ] ) => ( { at: t0 + after, center } ) ) );
	} );
	const lookAt = () => {
		// How much of the recording's width shows.
		const visible = ( frame.clientWidth / frame.clientHeight ) * ( 9 / 16 );
		if ( ! look.length || visible > 0.99 ) {
			video.style.objectPosition = '';
			return;
		}
		const time = video.currentTime;
		const next = look.findLastIndex( ( { at } ) => at <= time );
		let center = look[ Math.max( next, 0 ) ].center;
		if ( next > 0 && ! reduceMotion.matches ) {
			const k = Math.min( ( time - look[ next ].at ) / PAN_SECONDS, 1 );
			center = look[ next - 1 ].center + ( center - look[ next - 1 ].center ) * k * k * ( 3 - 2 * k );
		}
		const left = Math.min( Math.max( center - visible / 2, 0 ), 1 - visible );
		video.style.objectPosition = `${ ( left / ( 1 - visible ) ) * 100 }% 50%`;
	};

	// Where you are in the tour, with a jump to each step and a way out. Both
	// jumps are instant: scrolling through would play every step on the way.
	const jumpTo = ( top ) => {
		leaveDemo();
		scrollTo( { top: scrollY + top, behavior: 'instant' } );
	};
	const nav = document.createElement( 'nav' );
	nav.className = 'cortext-story__nav';
	nav.setAttribute( 'aria-label', 'Tour steps' );
	const list = document.createElement( 'ol' );
	const jumps = tourSteps.map( ( step, index ) => {
		const jump = document.createElement( 'button' );
		jump.type = 'button';
		const title = step.querySelector( 'h2' ).textContent;
		jump.title = title;
		jump.setAttribute( 'aria-label', `${ index + 1 } of ${ tourSteps.length }: ${ title }` );
		// Just past the middle of the screen, where a step starts to play.
		jump.addEventListener( 'click', () => jumpTo( step.getBoundingClientRect().top - innerHeight / 2 + 2 ) );
		const item = document.createElement( 'li' );
		item.append( jump );
		list.append( item );
		return jump;
	} );
	nav.append( list );
	const after = root.parentElement.nextElementSibling;
	if ( after ) {
		after.id ||= 'after-tour';
		after.tabIndex = -1;
		const skip = document.createElement( 'a' );
		skip.href = `#${ after.id }`;
		skip.innerHTML = 'Skip the tour <span aria-hidden="true">↓</span>';
		skip.addEventListener( 'click', ( event ) => {
			event.preventDefault();
			const header = document.querySelector( '.site-header' )?.offsetHeight ?? 0;
			jumpTo( after.getBoundingClientRect().top - header );
			after.focus( { preventScroll: true } );
		} );
		nav.append( skip );
	}
	frame.after( nav );
	const showPosition = ( step ) => {
		const current = tourSteps.indexOf( step );
		jumps.forEach( ( jump, index ) => {
			jump.classList.toggle( 'is-done', index < current );
			if ( index === current ) {
				jump.setAttribute( 'aria-current', 'step' );
			} else {
				jump.removeAttribute( 'aria-current' );
			}
		} );
	};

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

	const activate = ( step ) => {
		// Scrolling on from where the demo couldn't start goes back to the tour.
		if ( root.classList.contains( 'is-failed' ) && failedStep === steps.find( ( s ) => s.classList.contains( 'is-active' ) ) ) {
			leaveDemo();
		}
		steps.forEach( ( s ) => s.classList.toggle( 'is-active', s === step ) );
		hint.lastChild.textContent = wide.matches ? ( destinations[ step.dataset.id ] ?? destinations.grid ).label : 'Try it in a new tab';
		showPosition( step );
		// The intro already shows above the recording on phones, so there the
		// first step's text waits under it instead of a blank.
		const text = captionText( tourSteps.includes( step ) ? step : tourSteps[ 0 ] );
		if ( caption.innerHTML !== text ) {
			caption.innerHTML = text;
			caption.classList.remove( 'is-in' );
			requestAnimationFrame( () => caption.classList.add( 'is-in' ) );
		}
		root.classList.toggle( 'is-touring', tourSteps.includes( step ) );
		root.classList.toggle( 'is-final', step.hasAttribute( 'data-final' ) );
	};

	// The text under the recording keeps the height of its longest step. If it
	// changed with each one, the page would move under the reader's finger, and
	// between two steps it would flip from one to the other on every frame.
	const holdCaption = () => {
		if ( ! caption.offsetWidth ) {
			return;
		}
		const ruler = caption.cloneNode();
		ruler.style.cssText = `min-height: 0; position: absolute; visibility: hidden; width: ${ caption.offsetWidth }px`;
		caption.after( ruler );
		const heights = tourSteps.map( ( step ) => {
			ruler.innerHTML = captionText( step );
			return ruler.offsetHeight;
		} );
		ruler.remove();
		caption.style.minHeight = `${ Math.max( ...heights ) }px`;
		root.style.setProperty( '--cortext-sticky-height', `${ caption.closest( '.cortext-story__sticky' ).offsetHeight }px` );
	};
	addEventListener( 'resize', holdCaption );
	document.fonts.ready.then( holdCaption );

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
					activate( step );
					// How far down the story people get.
					count( 'cortext-website-story', step.dataset.id || 'final' );
				}
				const progress = ( middle - box.top ) / box.height;
				return +step.dataset.t0 + progress * ( step.dataset.t1 - step.dataset.t0 );
			}
		}
		// Past the end, maybe with a jump: the tour waits on its last step.
		const last = steps.at( -1 );
		if ( ! last.classList.contains( 'is-active' ) ) {
			activate( last );
		}
		return +last.dataset.t1;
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
		lookAt();
		fillBar();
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

	// The waiting screen: what the code is doing, as a list. A line is done only
	// when the code knows it is, so there is no percentage.
	const waitBox = document.createElement( 'div' );
	waitBox.className = 'cortext-story__wait';
	waitBox.tabIndex = -1;
	waitBox.setAttribute( 'role', 'group' );
	waitBox.innerHTML = `<img src="${ icon }" alt="" width="44" height="44" /><p class="cortext-story__wait-title" id="cortext-story-wait"></p><p class="cortext-story__wait-note"></p><ol></ol>`;
	waitBox.setAttribute( 'aria-labelledby', 'cortext-story-wait' );
	liveBox.firstElementChild.prepend( waitBox );
	const actions = document.createElement( 'div' );
	actions.className = 'cortext-story__actions';
	const cancel = document.createElement( 'button' );
	cancel.type = 'button';
	cancel.textContent = 'Back to the tour';
	cancel.addEventListener( 'click', () => closeLive() );
	actions.append( cancel );
	liveBox.firstElementChild.append( actions );

	const wait = { stages: [], at: 0, last: '' };
	const showWait = () => {
		const lines = [ ...wait.stages, wait.last ];
		waitBox.querySelector( 'ol' ).replaceChildren(
			...lines.map( ( line, index ) => {
				const item = document.createElement( 'li' );
				item.className = index < wait.at ? 'is-done' : index === wait.at ? 'is-now' : '';
				item.textContent = line;
				return item;
			} )
		);
		// Out of sight, for screen readers.
		if ( root.classList.contains( 'is-starting' ) ) {
			status.textContent = `${ wait.at + 1 } of ${ lines.length }: ${ lines[ wait.at ] }`;
		}
	};
	const setWait = ( stages, at ) => {
		Object.assign( wait, { stages, at } );
		showWait();
	};
	const describeWait = ( saved ) => {
		waitBox.querySelector( '.cortext-story__wait-title' ).textContent = saved ? 'Opening your own Cortext' : 'Setting up your own Cortext';
		waitBox.querySelector( '.cortext-story__wait-note' ).textContent = saved
			? 'It’s the copy saved in this browser.'
			: 'The first time takes a moment. After that it opens from your browser.';
		setWait( saved ? [ 'Your saved copy' ] : [ 'WordPress', 'Cortext and its sample library' ], 0 );
	};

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
			setWait( [ 'Your saved copy', `Cortext ${ plugin.version }` ], 1 );
			const download = await fetch( plugin.download_link, { signal: AbortSignal.timeout( 30000 ) } );
			if ( ! download.ok ) {
				throw new Error( `Cortext's download answered ${ download.status }` );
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
			setWait( [ 'Your saved copy' ], 0 );
			return detached ? reopen() : client;
		}
	};

	const boot = async () => {
		const isSaved = () => localStorage.getItem( SITE ) === 'saved';
		let saved = isSaved();
		describeWait( saved );
		const playground = await import( 'https://playground.wordpress.net/client/index.js' );
		const doneUpdating = await holdCopy();
		// Another tab may have saved it while this one waited.
		if ( saved !== isSaved() ) {
			saved = isSaved();
			describeWait( saved );
		}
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
						landingPage: '/wp-admin/admin.php?page=cortext',
						login: true,
						steps: [
							{ step: 'installPlugin', pluginData: { resource: 'wordpress.org/plugins', slug: 'cortext' }, options: { activate: true } },
							// The samples come ready-made. Cortext creates them, more slowly, if that fails.
							{
								step: 'runPHP',
								code: `<?php require '/wordpress/wp-load.php';
									require_once ABSPATH . 'wp-admin/includes/file.php';
									WP_Filesystem();
									$zip = download_url( 'https://raw.githubusercontent.com/Automattic/cortext/main/playground/samples/library.zip', 30 );
									if ( ! is_wp_error( $zip ) && true === unzip_file( $zip, '/tmp/cortext-samples' ) ) {
										require '/tmp/cortext-samples/import.php';
									} else {
										( new \\Cortext\\CLI\\SeedDummyCollections() )->seed_sample_content();
									}`,
							},
						],
				  },
			shouldInstallWordPress: ! saved,
			mounts: saved ? [ mount ] : [],
			onClientConnected: () => ! saved && setWait( wait.stages, 1 ),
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
		setWait( wait.stages, wait.stages.length );
	};
	// A failed start is forgotten, so the next try starts again.
	const ensureBooted = () =>
		( booting ??= boot().catch( ( error ) => {
			booting = null;
			throw error;
		} ) );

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

	// Where each step continues in the real app, how Bookshelf shows, what the
	// hint over the frame says and what the waiting screen ends with.
	const destinations = {
		intro: { ready: 'Pride and Prejudice, ready to edit', label: 'Open this book', path: () => live.paths.book },
		page: { ready: 'Pride and Prejudice, ready to edit', label: 'Open this book', path: () => live.paths.book },
		fields: { ready: 'Pride and Prejudice, ready to edit', label: 'Open this book', path: () => live.paths.book },
		mention: { ready: 'Pride and Prejudice, ready to edit', label: 'Open this book', path: () => live.paths.book },
		trait: { ready: 'Pride and Prejudice, ready to edit', label: 'Open this book', path: () => live.paths.book },
		collection: { ready: 'Bookshelf, as a table', label: 'Try the table', path: () => live.paths.shelf, layout: 'table' },
		author: { ready: 'Jane Austen, ready to edit', label: 'Open Jane Austen', path: () => live.paths.author },
		board: { ready: 'Bookshelf, as a board', label: 'Try the board', path: () => live.paths.shelf, layout: 'board' },
		grid: { ready: 'Bookshelf, as a grid', label: 'Try the grid', path: () => live.paths.shelf, layout: 'grid' },
		// Bring your own export.
		import: { ready: 'The Notion import', label: 'Import your Notion', path: () => 'settings/import' },
	};

	// Where focus goes back to when the demo closes: the button that opened
	// it from elsewhere on the page, or the recording.
	let opener = null;

	// Each opening gets a number, so one that was left midway knows to stop.
	let attempt = 0;

	const openLive = async ( from = null, at = null ) => {
		if ( root.classList.contains( 'is-live' ) || root.classList.contains( 'is-starting' ) ) {
			return;
		}
		opener = from;
		const step = at ?? steps.find( ( s ) => s.classList.contains( 'is-active' ) );
		const destination = destinations[ step?.dataset.id ] ?? destinations.grid;
		const current = ++attempt;
		const left = () => current !== attempt || ! root.classList.contains( 'is-starting' );
		count( 'cortext-website-demo', 'try' );
		root.classList.remove( 'is-failed' );
		root.classList.add( 'is-starting' );
		wait.last = destination.ready;
		const booted = ensureBooted();
		showWait();
		// The overlay opens to the keyboard right away: its first stop is "Back to the tour".
		syncInert();
		waitBox.focus( { preventScroll: true } );
		try {
			await booted;
			if ( left() ) {
				return;
			}
			count( 'cortext-website-demo', 'opened' );
			const path = destination.path();
			if ( ! path ) {
				// Not in the sample content yet: Cortext opens on its home.
				wait.last = 'Cortext, ready to use';
				showWait();
			}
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
			if ( left() ) {
				return;
			}
			await live.client.goTo( url );
			if ( fixBoard ) {
				for ( let i = 0; i < 20 && ! left() && ( await shelfModified() ) === before; i++ ) {
					await new Promise( ( resolve ) => setTimeout( resolve, 500 ) );
				}
				if ( left() ) {
					return;
				}
				await setShelfLayout( 'board' );
				await live.client.goTo( '/wp-admin/' );
				await live.client.goTo( url );
				live.boardSet = true;
			}
		} catch {
			count( 'cortext-website-demo', 'failed' );
			if ( left() ) {
				return;
			}
			failedStep = step;
			const focused = waitBox.contains( document.activeElement ) || actions.contains( document.activeElement );
			root.classList.replace( 'is-starting', 'is-failed' );
			status.textContent = "Couldn't start Cortext here. Try again, or use the demo.";
			if ( focused ) {
				retry.focus( { preventScroll: true } );
			}
			return;
		}
		if ( left() ) {
			return;
		}
		live.step = step;
		root.classList.remove( 'is-starting' );
		root.classList.add( 'is-live' );
		iframe.tabIndex = 0;
		iframe.focus();
	};

	// Back to the recording. The copy stays loaded, or keeps starting in the
	// background, so trying again is quick.
	const leaveDemo = () => {
		root.classList.remove( 'is-live', 'is-starting', 'is-failed' );
		iframe.tabIndex = -1;
		live.step = null;
		status.textContent = idleStatus();
	};
	const closeLive = () => {
		if ( ! root.matches( '.is-live, .is-starting, .is-failed' ) ) {
			return;
		}
		leaveDemo();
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
		actions.append( elsewhere );
		// On small screens the button itself opens the new tab, so one is enough.
		const showWhere = () => {
			elsewhere.hidden = ! wide.matches;
			if ( ! root.matches( '.is-starting, .is-live, .is-failed' ) ) {
				status.textContent = idleStatus();
			}
		};
		showWhere();
		wide.addEventListener( 'change', showWhere );
	}

	const openDemo = () => {
		if ( wide.matches || ! playgroundUrl ) {
			openLive();
			return;
		}
		count( 'cortext-website-click', 'playground' );
		open( playgroundUrl, '_blank', 'noopener' );
	};
	retry.addEventListener( 'click', openDemo );
	root.querySelector( '.cortext-story__try-button' )?.addEventListener( 'click', openDemo );
	video.addEventListener( 'click', openDemo );
	if ( ! wide.matches ) {
		video.setAttribute( 'aria-label', 'Try Cortext in a new tab' );
	}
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
			openDemo();
		}
	} );

	// Boot in the background once the page is idle, so the real thing is ready
	// by the time someone reaches it. Not on small screens or with data saver.
	if ( wide.matches && ! navigator.connection?.saveData ) {
		const whenIdle = ( fn ) => ( window.requestIdleCallback ? requestIdleCallback( fn, { timeout: 2000 } ) : setTimeout( fn, 500 ) );
		const start = () => whenIdle( () => ensureBooted().catch( () => {} ) );
		if ( document.readyState === 'complete' ) {
			start();
		} else {
			addEventListener( 'load', start );
		}
	}
}
