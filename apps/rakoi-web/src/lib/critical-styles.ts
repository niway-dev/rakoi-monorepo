/**
 * The page colors, inlined in <head> so nothing flashes before the stylesheet
 * loads. The values are `--background` and `--foreground` of the Marea theme,
 * picked by the theme cookie's class on <html>.
 */
export const criticalStyles = `
  html.dark, html.dark body {
    background-color: #07080b;
    color: #f2f7f9;
    margin: 0;
    padding: 0;
  }
  html.light, html.light body {
    background-color: #f5fcfe;
    color: #0b1f2a;
    margin: 0;
    padding: 0;
  }
`;
