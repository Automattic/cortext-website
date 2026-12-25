<?php
/**
 * Theme functions for Cortext Website.
 *
 * @package Cortext_Website
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Configure theme supports and editor styles.
 */
function cortext_website_setup() {
	add_theme_support( 'automatic-feed-links' );
	add_theme_support( 'custom-logo', array(
		'height'      => 256,
		'width'       => 256,
		'flex-height' => true,
		'flex-width'  => true,
	) );
	add_theme_support( 'editor-styles' );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'responsive-embeds' );
	add_theme_support( 'title-tag' );
	add_editor_style( 'style.css' );
	register_nav_menus( array(
		'primary' => __( 'Primary navigation', 'cortext-website' ),
	) );

	register_block_pattern_category(
		'cortext',
		array( 'label' => __( 'Cortext', 'cortext-website' ) )
	);
}
add_action( 'after_setup_theme', 'cortext_website_setup' );

/**
 * Load the single, dependency-free stylesheet.
 */
function cortext_website_enqueue_styles() {
	$theme = wp_get_theme();
	wp_enqueue_style(
		'cortext-website',
		get_stylesheet_uri(),
		array(),
		$theme->get( 'Version' )
	);
}
add_action( 'wp_enqueue_scripts', 'cortext_website_enqueue_styles' );

/**
 * Load the story script only on pages that use the story pattern.
 */
function cortext_website_enqueue_story() {
	if ( ! is_singular() || ! str_contains( (string) get_post_field( 'post_content', get_queried_object_id() ), 'cortext-story' ) ) {
		return;
	}
	wp_enqueue_script_module(
		'cortext-website-story',
		get_theme_file_uri( 'assets/js/story.js' ),
		array(),
		wp_get_theme()->get( 'Version' )
	);
}
add_action( 'wp_enqueue_scripts', 'cortext_website_enqueue_story' );

/**
 * Count clicks on the links that lead to Cortext, on every page.
 */
function cortext_website_enqueue_clicks() {
	wp_enqueue_script_module(
		'cortext-website-clicks',
		get_theme_file_uri( 'assets/js/clicks.js' ),
		array(),
		wp_get_theme()->get( 'Version' )
	);
}
add_action( 'wp_enqueue_scripts', 'cortext_website_enqueue_clicks' );

/**
 * Load what the roadmap page adds to Cortext's collection view.
 */
function cortext_website_enqueue_roadmap() {
	if ( ! is_page( 'roadmap' ) ) {
		return;
	}
	wp_enqueue_script_module(
		'cortext-website-roadmap',
		get_theme_file_uri( 'assets/js/roadmap.js' ),
		array(),
		wp_get_theme()->get( 'Version' )
	);
}
add_action( 'wp_enqueue_scripts', 'cortext_website_enqueue_roadmap' );

/**
 * Show published Cortext documents, like the roadmap's features, in this
 * theme's single-crtxt_document.html, with the site's header and footer.
 * WordPress has already picked that template when Cortext swaps in its own.
 *
 * @param string $template Template file about to load.
 * @return string
 */
function cortext_website_document_template( $template ) {
	return is_singular( 'crtxt_document' ) ? ABSPATH . WPINC . '/template-canvas.php' : $template;
}
add_filter( 'template_include', 'cortext_website_document_template', 20 );

/**
 * The roadmap's collection has to be published for its features to show, so
 * it gets an address of its own. Send it to the page.
 */
function cortext_website_redirect_roadmap_collection() {
	if ( is_singular( 'crtxt_document' ) && 'roadmap' === get_queried_object()->post_name ) {
		wp_safe_redirect( home_url( '/roadmap/' ), 301 );
		exit;
	}
}
add_action( 'template_redirect', 'cortext_website_redirect_roadmap_collection' );

/**
 * Let blocks show what the Cortext plugin needs, as WordPress.org lists it, so
 * a release never leaves an old minimum on the site. When WordPress.org can't
 * be reached, the block keeps the text it was saved with.
 */
function cortext_website_register_plugin_bindings() {
	register_block_bindings_source(
		'cortext-website/plugin',
		array(
			'label'              => __( 'Cortext on WordPress.org', 'cortext-website' ),
			'get_value_callback' => 'cortext_website_plugin_binding_value',
		)
	);
}
add_action( 'init', 'cortext_website_register_plugin_bindings' );

/**
 * Return a value for the cortext-website/plugin binding source.
 *
 * @param array $args Binding arguments; `key` picks the value.
 * @return string|null
 */
function cortext_website_plugin_binding_value( $args ) {
	$info = get_transient( 'cortext_website_plugin_info' );
	if ( false === $info ) {
		$response = wp_remote_get( 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request[slug]=cortext', array( 'timeout' => 3 ) );
		$body     = json_decode( wp_remote_retrieve_body( $response ), true );
		$info     = is_array( $body ) && ! empty( $body['requires'] ) ? $body : array();
		// Ask again in an hour after a failure, twice a day otherwise.
		set_transient( 'cortext_website_plugin_info', $info, $info ? 12 * HOUR_IN_SECONDS : HOUR_IN_SECONDS );
	}

	if ( 'requirements' === ( $args['key'] ?? '' ) && ! empty( $info['requires'] ) && ! empty( $info['requires_php'] ) ) {
		/* translators: 1: WordPress version, 2: PHP version. */
		return sprintf( __( 'Needs WordPress %1$s and PHP %2$s.', 'cortext-website' ), $info['requires'], $info['requires_php'] );
	}

	return null;
}

/**
 * Let the Mac download button point straight at the latest release's disk
 * image. When GitHub can't be read, the button keeps the address it was saved
 * with: the page of the latest release.
 */
function cortext_website_register_mac_bindings() {
	register_block_bindings_source(
		'cortext-website/mac',
		array(
			'label'              => __( 'Cortext for Mac', 'cortext-website' ),
			'get_value_callback' => 'cortext_website_mac_download_url',
		)
	);
}
add_action( 'init', 'cortext_website_register_mac_bindings' );

/**
 * Return the address of the latest disk image, from the file the Mac app reads
 * to update itself. Unlike GitHub's API, it has no hourly limit per server.
 *
 * @return string|null
 */
function cortext_website_mac_download_url() {
	$url = get_transient( 'cortext_website_mac_download' );
	if ( false === $url ) {
		$releases = 'https://github.com/Automattic/cortext/releases/';
		$response = wp_remote_get( $releases . 'latest/download/latest-mac.yml', array( 'timeout' => 3 ) );
		$body     = 200 === wp_remote_retrieve_response_code( $response ) ? wp_remote_retrieve_body( $response ) : '';
		$found    = preg_match( '/^version: (\d+\.\d+\.\d+)\s*$/m', $body, $version )
			&& preg_match( '/^\s*- url: ([\w.-]+\.dmg)\s*$/m', $body, $file );
		$url      = $found ? "{$releases}download/{$version[1]}/{$file[1]}" : '';
		// Follow a new release within the hour, and ask again soon after a failure.
		set_transient( 'cortext_website_mac_download', $url, $url ? HOUR_IN_SECONDS : 5 * MINUTE_IN_SECONDS );
	}

	return $url ? $url : null;
}

/**
 * On the blog, only the newest post shows its image.
 *
 * @param string $content Rendered block.
 * @param array  $block   Parsed block.
 * @return string
 */
function cortext_website_feature_latest_post( $content, $block ) {
	if ( 'post-card__image' !== ( $block['attrs']['className'] ?? '' ) ) {
		return $content;
	}

	$latest = $GLOBALS['wp_query']->posts[0] ?? null;
	return ! is_paged() && $latest && get_the_ID() === $latest->ID ? $content : '';
}
add_filter( 'render_block_core/post-featured-image', 'cortext_website_feature_latest_post', 10, 2 );

/**
 * Keep public discussion disabled. The site does not expose a comment form.
 */
function cortext_website_disable_comments_support() {
	remove_post_type_support( 'post', 'comments' );
	remove_post_type_support( 'post', 'trackbacks' );
	remove_post_type_support( 'page', 'comments' );
	remove_post_type_support( 'page', 'trackbacks' );
}
add_action( 'init', 'cortext_website_disable_comments_support', 100 );
add_filter( 'comments_open', '__return_false', 20 );
add_filter( 'pings_open', '__return_false', 20 );
add_filter( 'feed_links_show_comments_feed', '__return_false' );

/**
 * Keep missing pages out of search indexes while allowing link discovery.
 *
 * @param array $robots Existing robots directives.
 * @return array
 */
function cortext_website_robots( $robots ) {
	if ( is_404() ) {
		$robots['noindex'] = true;
		$robots['follow']  = true;
	}

	return $robots;
}
add_filter( 'wp_robots', 'cortext_website_robots' );

/**
 * Use a compact title separator.
 *
 * @return string
 */
function cortext_website_document_title_separator() {
	return '|';
}
add_filter( 'document_title_separator', 'cortext_website_document_title_separator' );

/**
 * Return a useful description for the current public view.
 *
 * @return string
 */
function cortext_website_meta_description() {
	if ( is_404() ) {
		return 'The requested page could not be found on Cortext.';
	}

	if ( is_front_page() ) {
		return 'A free, open-source knowledge base that lives in WordPress. Already have a site? It’s one plugin away. If not, it runs on your Mac or right here in your browser.';
	}

	if ( is_home() ) {
		return 'Notes from Cortext: product updates, release details, and ideas for building a knowledge base you own.';
	}

	if ( is_singular() ) {
		$description = get_the_excerpt();
		if ( ! $description ) {
			$description = wp_trim_words( wp_strip_all_tags( get_the_content() ), 28 );
		}
		return $description;
	}

	if ( is_search() ) {
		return sprintf( 'Search results for “%s” on Cortext.', get_search_query() );
	}

	if ( is_archive() ) {
		$description = wp_strip_all_tags( get_the_archive_description() );
		return $description ? $description : 'Browse the Cortext archive.';
	}

	return get_bloginfo( 'description' );
}

/**
 * Return the canonical URL for the current view.
 *
 * @return string
 */
function cortext_website_canonical_url() {
	if ( is_404() ) {
		return '';
	}

	if ( is_singular() ) {
		return wp_get_canonical_url();
	}

	if ( is_front_page() ) {
		return home_url( '/' );
	}

	if ( is_home() ) {
		$page_for_posts = (int) get_option( 'page_for_posts' );
		return $page_for_posts ? get_permalink( $page_for_posts ) : home_url( '/blog/' );
	}

	if ( is_search() ) {
		return get_search_link();
	}

	return get_pagenum_link( max( 1, get_query_var( 'paged' ) ) );
}

/**
 * Print the small set of metadata the site needs without adding a plugin.
 */
function cortext_website_head_metadata() {
	if ( is_admin() || is_feed() ) {
		return;
	}

	$description = cortext_website_meta_description();
	$canonical   = cortext_website_canonical_url();
	$title       = wp_get_document_title();
	$type        = is_single() ? 'article' : 'website';
	$has_thumbnail = is_singular() && has_post_thumbnail();
	$image         = $has_thumbnail
		? get_the_post_thumbnail_url( null, 'full' )
		: get_theme_file_uri( 'assets/images/banner.jpg' );

	if ( $canonical ) {
		printf( "\n<link rel=\"canonical\" href=\"%s\" />\n", esc_url( $canonical ) );
	}

	printf( '<meta name="description" content="%s" />' . "\n", esc_attr( $description ) );
	printf( '<meta property="og:site_name" content="%s" />' . "\n", esc_attr( get_bloginfo( 'name' ) ) );
	printf( '<meta property="og:type" content="%s" />' . "\n", esc_attr( $type ) );
	printf( '<meta property="og:title" content="%s" />' . "\n", esc_attr( $title ) );
	printf( '<meta property="og:description" content="%s" />' . "\n", esc_attr( $description ) );
	if ( $canonical ) {
		printf( '<meta property="og:url" content="%s" />' . "\n", esc_url( $canonical ) );
	}
	printf( '<meta property="og:image" content="%s" />' . "\n", esc_url( $image ) );

	// The share card ships at a fixed size. Declaring it saves scrapers a fetch
	// and stops them guessing a crop.
	if ( ! $has_thumbnail ) {
		echo '<meta property="og:image:width" content="1200" />' . "\n";
		echo '<meta property="og:image:height" content="630" />' . "\n";
		printf( '<meta property="og:image:alt" content="%s" />' . "\n", esc_attr( get_bloginfo( 'name' ) ) );
	}

	echo '<meta name="twitter:card" content="summary_large_image" />' . "\n";
}
remove_action( 'wp_head', 'rel_canonical' );
add_action( 'wp_head', 'cortext_website_head_metadata', 2 );

// Jetpack ships its own Open Graph and SEO tags, which would duplicate every tag
// above and leave scrapers to pick between two different titles and images.
add_filter( 'jetpack_enable_open_graph', '__return_false' );
add_filter( 'jetpack_seo_meta_tags_enabled', '__return_false' );
