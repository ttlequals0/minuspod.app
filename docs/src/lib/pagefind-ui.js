import { PagefindUI as Base } from '@pagefind/default-ui/npm_dist/mjs/ui-core.mjs';
import { AUDIENCE_FILTER, audience } from '../../../shared/developer-pages.mjs';

// Starlight's search builds this in place of Pagefind's class (alias in astro.config.mjs).
// Developer pages are left out of the results until the box is ticked; on a developer page it
// starts ticked.
export class PagefindUI extends Base {
  constructor(opts) {
    const root = document.querySelector(opts.element);
    const slug = location.pathname.slice(opts.baseUrl.length).replace(/^\//, '');
    super(opts);
    const label = document.createElement('label');
    label.className = 'developer-docs-toggle';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = audience(slug) === 'developer';
    label.append(box, ' Show developer docs');
    root.querySelector('.pagefind-ui__drawer').before(label);
    const apply = () => this.triggerFilters(box.checked ? {} : { [AUDIENCE_FILTER]: 'user' });
    box.addEventListener('change', apply);
    apply();
  }
}
