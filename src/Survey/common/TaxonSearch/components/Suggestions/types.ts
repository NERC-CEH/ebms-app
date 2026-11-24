import type { SearchResult } from '@flumens/models';

export type SuggestionResult = SearchResult & {
  isFavourite?: boolean;
  isRecorded?: boolean;
};

export const getTaxonName = (taxon: SuggestionResult) =>
  taxon.foundInName === 'commonName'
    ? (taxon.commonName ?? '')
    : (taxon.scientificName ?? '');
