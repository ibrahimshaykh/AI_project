// Where LinkedIn shows the open job. Each list is tried in order. LinkedIn renames its classes from
// time to time: if no badge appears, update these.
export const SELECTORS = {
  title: ['.job-details-jobs-unified-top-card__job-title', '.top-card-layout__title', 'h1'],
  company: ['.job-details-jobs-unified-top-card__company-name', '.topcard__org-name-link'],
  description: ['#job-details', '.jobs-description__content', '.description__text'],
};

// The first visible element with text; LinkedIn can keep hidden copies around.
export function findElement(doc, field) {
  // a bare h1 is the job title only on a single job's page; elsewhere it is a page heading
  const single = doc.location.pathname.startsWith('/jobs/view/');
  for (const selector of SELECTORS[field].filter((s) => s !== 'h1' || single)) {
    for (const element of doc.querySelectorAll(selector)) {
      if (element.getClientRects().length && element.innerText.trim()) return element;
    }
  }
  return null;
}

// innerText, not textContent: the red-flag rules depend on lines and list items.
export function readPosting(doc) {
  const read = (field) => findElement(doc, field)?.innerText.trim() ?? '';
  const posting = { title: read('title'), company: read('company'), description: read('description') };
  return posting.title && posting.description ? posting : null;
}
