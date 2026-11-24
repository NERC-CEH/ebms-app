import axios from 'axios';
import { taxaStore, taxonListsStore } from './store';
import TaxonList from './taxonList';

jest.mock('axios');

jest.mock('common/config', () => ({
  backend: { indicia: { url: 'https://example.org' } },
}));

jest.mock('./store', () => ({
  taxonListsStore: { save: jest.fn().mockResolvedValue(undefined) },
  taxaStore: {
    fetchSpecies: jest.fn().mockResolvedValue([]),
    replaceSpecies: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('TaxonList', () => {
  beforeEach(() => jest.clearAllMocks());

  /* eslint-disable @typescript-eslint/naming-convention */
  it.each([
    {},
    { data: null },
    {
      data: [
        {
          taxa_taxon_list_id: 'bad-id',
          taxon_group_id: '114',
          taxon: 'Vanessa atalanta',
          language_iso: 'lat',
        },
      ],
    },
  ])(
    'does not replace offline taxa when a report is malformed (%j)',
    async response => {
      // Given
      jest.mocked(axios.get).mockResolvedValueOnce({ data: response });
      const list = TaxonList.fromDTO(
        { id: 123, type: 'list', taxonGroups: [] },
        { skipStore: true }
      );

      // When
      const fetch = list.fetchRemoteSpecies();

      // Then
      await expect(fetch).rejects.toThrow();
      expect(taxaStore.replaceSpecies).not.toHaveBeenCalled();
    }
  );

  /* eslint-enable @typescript-eslint/naming-convention */

  it('accepts an explicitly empty report', async () => {
    // Given
    jest.mocked(axios.get).mockResolvedValueOnce({ data: { data: [] } });
    const list = TaxonList.fromDTO(
      { id: 123, type: 'list', taxonGroups: [] },
      { skipStore: true }
    );

    // When
    await list.fetchRemoteSpecies();

    // Then
    expect(taxaStore.replaceSpecies).toHaveBeenCalledWith('123_list', []);
  });

  it('validates and normalizes remote species before replacing offline taxa', async () => {
    // Given
    /* eslint-disable @typescript-eslint/naming-convention */
    jest.mocked(axios.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            taxa_taxon_list_id: '123',
            taxon_group_id: '114',
            preferred_taxa_taxon_list_id: '',
            parent_id: null,
            taxon: 'Vanessa atalanta',
            language_iso: 'lat',
            attributes: '{"country":"GB"}',
          },
        ],
      },
    });
    /* eslint-enable @typescript-eslint/naming-convention */
    const list = TaxonList.fromDTO(
      { id: 123, type: 'list', taxonGroups: [] },
      { skipStore: true }
    );

    // When
    await list.fetchRemoteSpecies();

    // Then
    expect(taxaStore.replaceSpecies).toHaveBeenCalledWith('123_list', [
      {
        id: 123,
        taxonGroupId: 114,
        preferredTaxaTaxonListId: null,
        parentId: null,
        taxon: 'Vanessa atalanta',
        languageIso: 'lat',
        externalKey: null,
        data: { country: 'GB' },
      },
    ]);
  });

  it('keeps eBMS list identities and deferred installation', async () => {
    // Given
    const listTitle = 'Custom list';
    const dto = {
      id: 123,
      type: 'custom_list' as const,
      title: listTitle,
      taxonGroups: [114],
      updatedOn: 1000,
    };
    const list = TaxonList.fromDTO(dto, { skipStore: true });

    // When
    await expect(list.save()).rejects.toThrow(
      'Trying to save locally without a store'
    );
    await list.save(true);

    // Then
    expect(list.cid).toBe('123_custom_list');
    expect(list.id).toBeUndefined();
    expect(list.updatedAt).toBe(1000);
    expect(list.syncedAt).toBe(1000);
    expect(list.data).toMatchObject({
      id: 123,
      type: 'custom_list',
      title: listTitle,
    });
    expect(taxonListsStore.save).toHaveBeenCalledWith(list.toJSON());
    expect(typeof list.fetchRemoteSpecies).toBe('function');
  });
});
