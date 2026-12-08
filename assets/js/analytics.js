/**
 * Visit and event counting for cortext.digital, sent to Umami and Matomo.
 * Neither sets cookies. Other scripts report through `window.cortextTrack`.
 *
 * Settings come from functions.php in `window.cortextAnalytics`; without them
 * (staging, local copies) nothing is sent.
 */

const settings = window.cortextAnalytics;

// Matomo needs its queue before its script loads.
window._paq = window._paq || [];

/**
 * Counts one event in both tools.
 *
 * @param {string} name     Event name, such as `try-click`.
 * @param {Object} data     Details: `category` and `label` for Matomo, the rest for Umami.
 */
window.cortextTrack = ( name, data = {} ) => {
	if ( ! settings ) {
		return;
	}
	const { category = 'Site', label, value, ...rest } = data;
	window.umami?.track( name, { ...rest, ...( label !== undefined && { label } ), ...( value !== undefined && { value } ) } );
	window._paq.push( [ 'trackEvent', category, name, label, value ].filter( ( part ) => part !== undefined ) );
};

if ( settings ) {
	const umami = document.createElement( 'script' );
	umami.defer = true;
	umami.src = settings.umamiScript;
	umami.dataset.websiteId = settings.umamiWebsite;
	umami.dataset.domains = location.hostname;
	document.head.append( umami );

	// Session replay and heatmaps. What it records (sampling, masking) is set
	// in Umami, which this script asks for when it loads.
	const recorder = document.createElement( 'script' );
	recorder.defer = true;
	recorder.src = settings.umamiRecorder;
	recorder.dataset.websiteId = settings.umamiWebsite;
	document.head.append( recorder );

	window._paq.push( [ 'disableCookies' ] );
	window._paq.push( [ 'enableLinkTracking' ] );
	window._paq.push( [ 'trackPageView' ] );
	window._paq.push( [ 'setTrackerUrl', `${ settings.matomoUrl }matomo.php` ] );
	window._paq.push( [ 'setSiteId', settings.matomoSite ] );
	const matomo = document.createElement( 'script' );
	matomo.async = true;
	matomo.src = `${ settings.matomoUrl }matomo.js`;
	document.head.append( matomo );
}

// Download and outbound clicks, wherever they are on the page.
document.addEventListener( 'click', ( event ) => {
	const link = event.target.closest?.( 'a[href]' );
	if ( ! link ) {
		return;
	}
	const url = new URL( link.href, location.href );
	const where = link.closest( 'header' ) ? 'header' : link.closest( 'footer' ) ? 'footer' : link.closest( '.cortext-story' ) ? 'story' : 'page';
	if ( url.origin === location.origin && url.pathname.startsWith( '/download' ) ) {
		window.cortextTrack( 'download-click', { category: 'Links', label: where, where } );
	} else if ( /\.(dmg|exe|zip|AppImage)$/i.test( url.pathname ) ) {
		window.cortextTrack( 'download-file', { category: 'Links', label: url.pathname.split( '/' ).pop(), where } );
	} else if ( url.origin !== location.origin && /^https?:/.test( url.protocol ) ) {
		window.cortextTrack( 'outbound', { category: 'Links', label: url.hostname + url.pathname, where } );
	}
} );
