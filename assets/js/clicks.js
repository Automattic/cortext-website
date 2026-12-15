/**
 * Counts clicks on the links that take people to Cortext: the demo, the
 * WordPress.org plugin, the Mac app and the code.
 */
import { count } from './counts.js';

const DESTINATIONS = [
	[ /^https:\/\/playground\.wordpress\.net\//, 'playground' ],
	[ /^https:\/\/wordpress\.org\/plugins\/cortext\b/, 'wporg' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\/releases\/(latest|download)\b|\.dmg$/, 'mac-app' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\/releases\/?$/, 'changelog' ],
	[ /^https:\/\/github\.com\/Automattic\/cortext\b/, 'github' ],
	[ /^https:\/\/cortext\.featurebase\.app\//, 'roadmap' ],
];

document.addEventListener( 'click', ( event ) => {
	const href = event.target.closest?.( 'a[href]' )?.href;
	const match = href && DESTINATIONS.find( ( [ pattern ] ) => pattern.test( href ) );
	if ( match ) {
		count( 'cortext-website-click', match[ 1 ] );
	}
} );
