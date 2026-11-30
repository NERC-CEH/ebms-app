import { Store } from '@flumens';
import GroupsStore from '@flumens/models/dist/Stores/Indicia/Groups';
import LocationsStore from '@flumens/models/dist/Stores/Indicia/Locations';
import TaxaStore from '@flumens/models/dist/Stores/Indicia/Taxa';
import TaxonListsStore from '@flumens/models/dist/Stores/Indicia/TaxonLists';
import SQLiteDatabase from '@flumens/models/dist/Stores/SQLiteDatabase';
import { isPlatform } from '@ionic/react';

const web = !isPlatform('hybrid');

export const db = new SQLiteDatabase({
  name: process.env.APP_DATABASE_NAME || 'indicia',
  web,
  debug: web,
});
export const mainStore = new Store({ name: 'main', db });
export const samplesStore = new Store({ name: 'samples', db });
export const taxonListsStore = new TaxonListsStore({ name: 'taxon_lists', db });
export const locationsStore = new LocationsStore({
  name: 'locations',
  db,
  taxonListsStore,
});
export const groupsStore = new GroupsStore({
  name: 'groups',
  db,
  locationsStore,
  taxonListsStore,
});

export const taxaStore = new TaxaStore({ db, taxonListsStore });

if (web) {
  Object.assign(window, {
    mainStore,
    samplesStore,
    groupsStore,
    locationsStore,
    taxonListsStore,
    taxaStore,
    db,
  });
}
