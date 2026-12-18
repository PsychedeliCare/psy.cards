/**
 * The Tools section as every page's search palette sees it: a name, a line
 * of description and a link per tool, in the page's language.
 */
import { tools, toolPath } from "../data/tools";
import type { Locale } from "./locales";
import { localePath } from "./locales";
import { toolT } from "./tools";

export type PageTool = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  hue: string;
  unreviewed: boolean;
};

export function pageTools(locale: Locale): PageTool[] {
  const tt = toolT(locale);
  return tools.map((tool) => ({
    id: tool.id,
    title: tt.text(`hub.names.${tool.id}`),
    subtitle: tt.text(`hub.taglines.${tool.id}`),
    href: localePath(locale, toolPath(tool.slug)),
    hue: tool.hue,
    unreviewed: tool.unreviewed,
  }));
}
