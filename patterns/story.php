<?php
/**
 * Title: Cortext story
 * Slug: cortext-website/story
 * Categories: cortext, featured
 * Description: A recording of Cortext that plays as you scroll, then opens a real copy in the browser.
 */

$cortext_story_video = get_theme_file_uri( 'assets/video/' );
?>
<!-- wp:group {"anchor":"product","align":"full","className":"cortext-story-wrap","layout":{"type":"default"}} -->
<div id="product" class="wp-block-group alignfull cortext-story-wrap"><!-- wp:html -->
<section class="cortext-story" data-video="<?php echo esc_url( $cortext_story_video ); ?>" aria-label="<?php esc_attr_e( 'Cortext, step by step', 'cortext-website' ); ?>">
	<div class="cortext-story__steps">
		<div class="cortext-story__step cortext-story__lead" data-id="intro">
			<h1><?php esc_html_e( 'Your knowledge should outlive the tool.', 'cortext-website' ); ?></h1>
			<p><?php esc_html_e( 'Nested pages, typed collections, relations and rollups. Built on WordPress, so nothing you write is locked to one app.', 'cortext-website' ); ?></p>
			<div class="wp-block-buttons cortext-story__ctas">
				<div class="wp-block-button"><button type="button" class="wp-block-button__link wp-element-button cortext-story__try-button"><?php esc_html_e( 'Try it in your browser', 'cortext-website' ); ?></button></div>
				<div class="wp-block-button is-style-outline"><a class="wp-block-button__link wp-element-button" href="/download/"><?php esc_html_e( 'Download', 'cortext-website' ); ?></a></div>
			</div>
			<p class="cortext-story__runs"><?php esc_html_e( 'Runs as a Mac app, on your own WordPress site, or in your browser. Scroll to see it work.', 'cortext-website' ); ?></p>
		</div>
		<div class="cortext-story__step" data-id="page"><h2><?php esc_html_e( 'Every book gets its own document.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'A cover, its details, and room to write about it.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="fields"><h2><?php esc_html_e( 'Properties when they help.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Author, year, genre, status. The writing stays where it was.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="mention"><h2><?php esc_html_e( 'Mention anything with @.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Type @ and pick a document. It becomes a link, icon and all.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="trait"><h2><?php esc_html_e( 'One document, several kinds.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Add the Recommendation trait and the same book shows up in Recommendations too, with its own properties. No copies.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="collection"><h2><?php esc_html_e( 'The same shape makes a collection.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Every book with those properties lands in one table you can sort and filter.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="author"><h2><?php esc_html_e( 'Links go both ways.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Open Jane Austen from any of her books. Her document already lists them all, with totals.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="board"><h2><?php esc_html_e( 'Plan it on a board.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Group the same books by status, and drag one over when you finish it.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="grid"><h2><?php esc_html_e( 'Or see them as covers.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Switch the same collection to a grid.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-id="import"><h2><?php esc_html_e( 'Bring your Notion.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'Upload a Notion export. Pages come in as documents and databases as collections, with their properties, icons and dates.', 'cortext-website' ); ?></p></div>
		<div class="cortext-story__step" data-final><h2><?php esc_html_e( 'Now it is yours.', 'cortext-website' ); ?></h2><p><?php esc_html_e( 'That was a recording. This one is real: a full Cortext workspace running in your browser, saved there until you clear it.', 'cortext-website' ); ?></p></div>
	</div>
	<div class="cortext-story__sticky">
		<div class="cortext-story__try" aria-hidden="true"><svg viewBox="0 0 190 170"><text x="4" y="40" transform="rotate(-6 60 30)"><?php esc_html_e( 'Try me', 'cortext-website' ); ?></text><path d="M120 34 C 168 52, 172 104, 132 152" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M118 128 L 131 154 L 154 139" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
		<div class="cortext-story__frame">
			<video muted playsinline preload="auto" tabindex="0" role="button" aria-label="<?php esc_attr_e( 'Open this step in a real Cortext, running in your browser', 'cortext-website' ); ?>"></video>
			<div class="cortext-story__live"><div><button type="button"><?php esc_html_e( 'Open your own copy', 'cortext-website' ); ?></button><small aria-live="polite"><?php esc_html_e( 'Runs in your browser. No account.', 'cortext-website' ); ?></small><div class="cortext-story__progress" aria-hidden="true"><i></i></div></div></div>
			<button type="button" class="cortext-story__back"><?php esc_html_e( 'Back to the tour', 'cortext-website' ); ?></button>
			<iframe title="<?php esc_attr_e( 'Cortext running in your browser', 'cortext-website' ); ?>" tabindex="-1"></iframe>
		</div>
		<div class="cortext-story__caption" aria-hidden="true"></div>
	</div>
</section>
<!-- /wp:html --></div>
<!-- /wp:group -->
