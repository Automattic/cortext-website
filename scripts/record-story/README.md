# Homepage story recording

Records the video behind the homepage scroll story from a real Cortext, so it can be redone whenever the app's interface changes.

```sh
./record.sh                       # Cortext from WordPress.org
./record.sh --plugin ~/cortext    # a built local checkout, to record before a release
```

It starts Cortext in Playground with the sample content, plays the story with a visible cursor, adds the zooms and writes to `out/`:

- `story-1600.mp4` and `story-1280.mp4`, for large and small screens.
- `story-timings.json`, when each step starts and ends. The page reads it, so a new recording needs no edits to the page.

A run takes about four minutes.

The import step uploads `reading-list-notion-export.zip`, an HTML export of a small Notion database of public-domain classics. Set `NOTION_EXPORT` to use another file.

## Needs

- Node and ffmpeg. The first run installs Playwright here.
- Google Chrome.
- The `screenstudio-alt` skill, for the cursor and zooms. Set `SCREENSTUDIO_RENDER` to its `render.py` if it isn't in the usual plugin folder.

## Changing the story

- `record.js` plays the steps. Each step starts with `mark( '<id>' )`.
- `story.json` sets the viewport and each step's zoom. `cx` and `cy` are fractions of the frame, so they survive a change of size.
- If the app's interface changes, the step that can't find its button fails with a timeout naming the element. Update that selector in `record.js` and run it again.

After recording, watch `out/story.mp4` once before replacing the videos the page uses.
