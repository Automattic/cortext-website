/**
 * Counts clicks on the links that take people to Cortext: the demo, the
 * WordPress.org plugin, the Mac app and the code. Also sends the demo buttons
 * to the demo inside the homepage.
 */
import { count } from './counts.js';

const DESTINATIONS = [
	[ /^https:\/\/playground\.wordpress\.net\//, 'playground' ],
	[ /^https:\/\/wordpress\.org\/plugins\/cortext\b/, 'wporg' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\/releases\/(latest|download)\b|\.dmg$/, 'mac-app' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\/releases\/?$/, 'changelog' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\b/, 'github' ],
	[ /^https:\/\/cortext\.digital\/roadmap\/$/, 'roadmap' ],
];

// The demo buttons open Cortext inside the homepage's tour, where the screen
// is wide enough for it; from other pages they go to the homepage first. On
// phones, and without JavaScript, they open Playground in a new tab.
const wide = matchMedia( '(min-width: 900px)' );

document.addEventListener( 'click', ( event ) => {
	const demo = event.target.closest?.( '.cortext-try-demo a' );
	if ( demo && wide.matches && ! event.metaKey && ! event.ctrlKey && ! event.shiftKey ) {
		event.preventDefault();
		const opened = ! document.dispatchEvent( new CustomEvent( 'cortext-website:try', { cancelable: true, detail: { opener: demo } } ) );
		if ( ! opened ) {
			location.assign( '/#try' );
		}
		return;
	}
	const href = event.target.closest?.( 'a[href]' )?.href;
	const match = href && DESTINATIONS.find( ( [ pattern ] ) => pattern.test( href ) );
	if ( match ) {
		count( 'cortext-website-click', match[ 1 ] );
	}
} );
