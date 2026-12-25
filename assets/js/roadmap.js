/**
 * Lets Back close a feature opened from the roadmap instead of leaving the
 * page, and puts the feature's address in the address bar to copy or reload.
 * Cortext opens and closes the panel; this only follows it.
 */
const roadmap = location.href;
let shown = null;

new MutationObserver( () => {
	const url = document.querySelector( '.cortext-public-peek__bar a' )?.href ?? null;
	if ( url === shown ) {
		return;
	}
	if ( ! url ) {
		// Closed on the page. The entry stays, to be reused, because going
		// back here could undo a click on a link that closed the panel.
		if ( history.state?.feature ) {
			history.replaceState( { closed: true }, '', roadmap );
		}
	} else if ( history.state?.feature || history.state?.closed ) {
		history.replaceState( { feature: true }, '', url );
	} else {
		history.pushState( { feature: true }, '', url );
	}
	shown = url;
} ).observe( document.body, { childList: true, subtree: true } );

addEventListener( 'popstate', () => {
	if ( history.state?.feature ) {
		// Forward to a feature: its own page.
		location.reload();
	} else if ( shown ) {
		document.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) );
	}
} );
