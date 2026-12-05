// Turns marks.json from a recording into the zoom regions render.py needs and
// the step timings the page reads, so a new recording needs no hand edits.
const fs = require( 'fs' );
const path = require( 'path' );

const OUT = process.env.OUT || path.join( __dirname, 'out' );
const story = require( './story.json' );
const marks = JSON.parse( fs.readFileSync( path.join( OUT, 'marks.json' ), 'utf8' ) );
// The recording is captured at twice the viewport size.
const sw = story.viewport.width * 2;
const sh = story.viewport.height * 2;
// Zoom in after the step settles, and back out before the next one starts.
const settle = { collection: marks[ 'table-ready' ] };

const steps = story.steps.map( ( step, i ) => {
	const t0 = marks[ step.id ];
	const t1 = i + 1 < story.steps.length ? marks[ story.steps[ i + 1 ].id ] : marks.end;
	if ( t0 === undefined || t1 === undefined ) {
		throw new Error( `No mark for step "${ step.id }" in marks.json.` );
	}
	return { ...step, t0, t1 };
} );

// The first step opens on the whole app; a zoom of 1 means none.
const regions = steps.filter( ( s ) => s.zoom.z > 1 ).map( ( s ) => ( {
	t0: +( ( settle[ s.id ] ?? s.t0 ) + 0.5 ).toFixed( 2 ),
	t1: +( s.t1 - 0.4 ).toFixed( 2 ),
	z: s.zoom.z,
	cx: Math.round( s.zoom.cx * sw ),
	cy: Math.round( s.zoom.cy * sh ),
} ) );

fs.writeFileSync( path.join( OUT, 'regions.json' ), JSON.stringify( regions, null, 1 ) );
fs.writeFileSync(
	path.join( OUT, 'story-timings.json' ),
	JSON.stringify( steps.map( ( s ) => ( { id: s.id, t0: +s.t0.toFixed( 2 ), t1: +s.t1.toFixed( 2 ) } ) ), null, 1 )
);
console.log( 'Steps:', steps.map( ( s ) => `${ s.id } ${ s.t0.toFixed( 1 ) }-${ s.t1.toFixed( 1 ) }s` ).join( ', ' ) );
