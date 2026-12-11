import "./spaces.css";

/**
 * The spaces pages' stylesheet (spaces, a space, an invite). A route file's own `import "….css"` stays in the script and stylesheet every page loads
 * first (the route's code splitting moves only what the page component uses: these files were
 * 84 KB of CSS on every page, home included), so the page component calls this instead and the
 * stylesheet comes with the page.
 */
export function spacesStyles() {}
