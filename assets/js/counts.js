/**
 * Plain totals in WordPress.com's MC Stats, with nothing that tells visitors
 * apart. Each one counts once per page view, only on the live site and not
 * for logged-in users.
 */
const counted = new Set();

export function count( group, bin ) {
	const key = `${ group }/${ bin }`;
	if ( counted.has( key ) || 'cortext.digital' !== location.hostname || document.body.classList.contains( 'logged-in' ) ) {
		return;
	}
	counted.add( key );
	const image = new Image();
	image.referrerPolicy = 'no-referrer';
	image.src = `https://pixel.wp.com/g.gif?v=wpcom-no-pv&x_${ group }=${ bin }&rand=${ Math.random() }`;
}
