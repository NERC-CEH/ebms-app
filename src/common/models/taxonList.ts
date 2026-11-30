import { observable } from 'mobx';
import axios from 'axios';
import { z } from 'zod';
import { ModelData } from '@flumens';
import IndiciaTaxonList, {
  type Options as TaxonListOptions,
} from '@flumens/models/dist/Indicia/TaxonList';
import config from 'common/config';
import { taxonListsStore, taxaStore } from './store';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const dtoSchema = z.object({
  id: z.number(),
  type: z.enum(['location', 'list', 'custom_list']),
  title: z.string().optional(),
  description: z.string().optional(),
  locationCode: z.string().optional(),
  taxonGroups: z.number().array(),
  coordinates: z.tuple([z.number(), z.number()]).optional(),
  updatedOn: z.number().optional(),
  size: z.number().optional(),
});

/* eslint-disable @typescript-eslint/naming-convention */
const remoteSpeciesSchema = z.object({
  taxa_taxon_list_id: z.string().regex(/^\d+$/),
  taxon_group_id: z.string().regex(/^\d+$/),
  preferred_taxa_taxon_list_id: z.string().regex(/^\d*$/).nullish(),
  parent_id: z.string().regex(/^\d*$/).nullish(),
  taxon: z.string().min(1),
  language_iso: z.string().min(1),
  external_key: z.string().nullish(),
  attributes: z.string().nullish(),
});

const remoteSpeciesResponseSchema = z.object({
  data: z.array(remoteSpeciesSchema),
});
/* eslint-enable @typescript-eslint/naming-convention */

export type DTO = z.infer<typeof dtoSchema>;

export type Data = ModelData &
  Omit<DTO, 'title' | 'updatedOn'> & { title: string };

type Options = Omit<TaxonListOptions<Data>, 'taxaStore'>;

export default class TaxonList extends IndiciaTaxonList<Data> {
  static fromDTO(
    dto: DTO,
    {
      skipStore,
      groupCids,
      locationCids,
    }: {
      skipStore?: boolean;
      groupCids?: string[];
      locationCids?: string[];
    } = {}
  ): TaxonList {
    return new TaxonList({
      // id: dto.id, // remote id is not unique
      cid: `${dto.id}_${dto.type}`, // unique client id
      data: {
        id: dto.id,
        type: dto.type,
        title: dto.title || '',
        description: dto.description,
        taxonGroups: dto.taxonGroups,
        coordinates: dto.coordinates,
        locationCode: dto.locationCode,
        size: dto.size,
      },
      updatedAt: dto.updatedOn,
      syncedAt: dto.updatedOn,
      skipStore,
      groupCids,
      locationCids,
    });
  }

  protected remote: {
    synchronising: boolean;
    url: string;
    getAccessToken: () => Promise<string>;
  };

  constructor(options: Options) {
    super({
      ...options,
      store: taxonListsStore,
      taxaStore,
    });

    this.remote = observable({
      synchronising: false,
      url: config.backend.indicia.url,
      getAccessToken: () =>
        Promise.resolve(process.env.APP_WAREHOUSE_ANON_TOKEN!),
    });
  }

  async fetchRemoteSpecies() {
    console.log(`📥 Model: Fetching species for list ${this.cid}`);

    const accessToken = await this.remote.getAccessToken();
    const warehouseURL = 'https://warehouse1.indicia.org.uk';
    const url = `${warehouseURL}/index.php/services/rest/reports/projects/ebms/ebms_app_species_list.xml`;
    const baseOptions = {
      params: {
        id: this.data.id,
        type: this.data.type,
      },
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 80000,
    };

    const LIMIT = 40000;

    const allSpecies: z.infer<typeof remoteSpeciesSchema>[] = [];
    let offset = 0;

    // Fetch in chunks to avoid overwhelming the API and the device.
    while (true) {
      // eslint-disable-next-line no-await-in-loop
      const res = await axios.get<unknown>(url, {
        ...baseOptions,
        params: { ...baseOptions.params, limit: LIMIT, offset },
      });

      // Invalid reports must not be mistaken for empty lists and erase offline taxa.
      const { data: batch } = remoteSpeciesResponseSchema.parse(res.data);
      allSpecies.push(...batch);

      if (batch.length < LIMIT) break;

      offset += LIMIT;
    }

    const data = allSpecies.map(item => ({
      id: Number(item.taxa_taxon_list_id),
      taxonGroupId: Number(item.taxon_group_id),
      preferredTaxaTaxonListId:
        Number(item.preferred_taxa_taxon_list_id) || null,
      parentId: Number(item.parent_id) || null,
      taxon: item.taxon,
      languageIso: item.language_iso,
      externalKey: item.external_key || null,
      data: item.attributes
        ? z.record(z.string(), z.unknown()).parse(JSON.parse(item.attributes))
        : {},
    }));

    await taxaStore.replaceSpecies(this.cid, data);

    console.log(`📥 Model: Fetching species for list ${this.cid} done`);
  }
}
