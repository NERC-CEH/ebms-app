import { when } from 'mobx';
import {
  thermometerOutline,
  calendarOutline,
  personOutline,
  cloudyOutline,
  moonOutline,
  informationCircleOutline,
} from 'ionicons/icons';
import SunCalc from 'suncalc';
import { z } from 'zod';
import {
  dateFormatISO,
  device,
  isValidLocation,
  Location,
  timeFormat,
  type YesNoInputConf,
} from '@flumens';
import { IonIcon, IonImg } from '@ionic/react';
import config from 'common/config';
import firstQuarterMoonIcon from 'common/images/first-quarter-moon.svg';
import fullIcon from 'common/images/full-moon.svg';
import lastQuarterIcon from 'common/images/last-quarter-moon.svg';
import newIcon from 'common/images/new-moon.svg';
import wanningCrescentIcon from 'common/images/waning-crescent-moon.svg';
import wanningGibbousIcon from 'common/images/waning-gibbous-moon.svg';
import waxingCrescentIcon from 'common/images/waxing-crescent-moon.svg';
import waxingGibbousIcon from 'common/images/waxing-gibbous-moon.svg';
import windIcon from 'common/images/wind.svg';
import { assignIfMissing } from 'common/models/utils';
import { fetchHistoricalWeather } from 'common/services/openWeather';
import appModel from 'models/app';
import locations from 'models/collections/locations';
import Occurrence, { Taxon } from 'models/occurrence';
import Sample from 'models/sample';
import userModel from 'models/user';
import {
  Survey,
  commentAttrOld,
  windDirectionValues,
  windSpeedValues,
  temperatureValues,
  dateAttr,
  appVersionAttr,
  backwardsTimeFormat,
  backwardsDateFormat,
  type Submission,
} from 'Survey/common/config';

type Type = Record<string, string>;

export const moonIcons: Type = {
  New: newIcon,
  'Waxing crescent': waxingCrescentIcon,
  'First quarter': firstQuarterMoonIcon,
  'Waxing gibbous': waxingGibbousIcon,
  Full: fullIcon,
  'Waning gibbous': wanningGibbousIcon,
  'Last quarter': lastQuarterIcon,
  'Waning crescent': wanningCrescentIcon,
};

export enum MachineInvolvement {
  /**
   * No involvement.
   */
  NONE = 0,
  /**
   * Human determined, machine suggestions were ignored.
   */
  HUMAN = 1,
  /**
   * Human chose a machine suggestion given a very low probability.
   */
  HUMAN_ACCEPTED_LESS_PREFERRED_LOW = 2,
  /**
   * Human chose a machine suggestion that was less-preferred.
   */
  HUMAN_ACCEPTED_LESS_PREFERRED = 3,
  /**
   * Human chose a machine suggestion that was the preferred choice.
   */
  HUMAN_ACCEPTED_PREFERRED = 4,
  /**
   * Machine determined with no human involvement.
   */
  MACHINE = 5,
}

const moonPhaseValues = [
  {
    id: 20827,
    prefix: <IonIcon src={newIcon} className="size-6" />,
    label: 'common.new',
    value: 'New',
  },
  {
    id: 20828,
    prefix: <IonIcon src={waxingCrescentIcon} className="size-6" />,
    label: 'moth.waxingCrescent',
    value: 'Waxing crescent',
  },
  {
    id: 20829,
    prefix: <IonIcon src={firstQuarterMoonIcon} className="size-6" />,
    label: 'moth.firstQuarter',
    value: 'First quarter',
  },
  {
    id: 20830,
    prefix: <IonIcon src={waxingGibbousIcon} className="size-6" />,
    label: 'moth.waxingGibbous',
    value: 'Waxing gibbous',
  },
  {
    id: 20831,
    prefix: <IonIcon src={fullIcon} className="size-6" />,
    label: 'moth.full',
    value: 'Full',
  },
  {
    id: 20832,
    prefix: <IonIcon src={wanningGibbousIcon} className="size-6" />,
    label: 'moth.waningGibbous',
    value: 'Waning gibbous',
  },
  {
    id: 20833,
    prefix: <IonIcon src={lastQuarterIcon} className="size-6" />,
    label: 'moth.lastQuarter',
    value: 'Last quarter',
  },
  {
    id: 20834,
    prefix: <IonIcon src={wanningCrescentIcon} className="size-6" />,
    label: 'moth.waningCrescent',
    value: 'Waning crescent',
  },
];

export const dissectionAttr = {
  id: 'identifiedViaDissection',
  type: 'yesNoInput',
  title: 'moth.identifiedViaDissection',
} as const satisfies YesNoInputConf;

export const useTemporarySiteAttr = {
  id: 'temporarySite',
  type: 'yesNoInput',
  title: 'moth.temporary',
  prefix: <IonIcon src={informationCircleOutline} className="size-6" />,
} as const;

export const trapEmptyingTimeAttr = {
  id: 'smpAttr:2028',
  remote: { values: backwardsTimeFormat },
} as const;

export const surveyEndDateAttr = {
  id: 'smpAttr:2029',
  remote: { values: backwardsDateFormat },
} as const;

export const tempMothTrapTypeAttr = {
  id: 'smpAttr:2056',
  choices: [
    { title: 'common.ledFunnelTrap', dataName: '24613' },
    { title: 'common.otherFunnelTrap', dataName: '24614' },
    { title: 'common.trap2Sheets', dataName: '24615' },
    { title: 'common.otherTrap', dataName: '24616' },
  ],
} as const;
export const tempMothTrapOtherTypeAttr = { id: 'smpAttr:2057' } as const;
export const tempMothTrapLampsAttr = { id: 'smpAttr:2058' } as const;

const getTrapLocation = (sample: Sample): Location | null => {
  if (sample.metadata[useTemporarySiteAttr.id]) {
    if (!sample.data.enteredSref) return null;

    const coords = sample.data.enteredSref?.split(' ').map(Number);
    return { latitude: coords?.[0], longitude: coords?.[1] };
  }

  const location = locations.idMap.get(sample.data.locationId || '');
  if (!location) return null;

  return location.data.location;
};

const getSetDefaultTime = (sample: Sample) => () => {
  const location = getTrapLocation(sample);
  if (!location || !isValidLocation(location)) return;

  // start time
  if (!sample.data.surveyStartTime) {
    // start time: sunset on the evening before the end date
    const startDate = new Date(sample.data.date ?? '');
    startDate.setDate(startDate.getDate() - 1);
    const { sunset } = SunCalc.getTimes(
      startDate,
      location.latitude,
      location.longitude
    );

    // apply user-configured sunset offset in minutes
    const offsetMs = appModel.data.mothSunsetOffset * 60 * 1000;
    const adjustedSunset = new Date(new Date(sunset).getTime() + offsetMs);
    sample.data.surveyStartTime = timeFormat.format(adjustedSunset);
    sample.save();
  }

  // end time
  if (!sample.data.surveyEndTime) {
    // end time: sunrise on the end date (defaults to the start date if not set)
    const endDate = new Date(sample.data[surveyEndDateAttr.id]!);
    const { sunrise } = SunCalc.getTimes(
      endDate,
      location.latitude,
      location.longitude
    );

    // apply user-configured sunrise offset in minutes
    const offsetMs = appModel.data.mothSunriseOffset * 60 * 1000;
    const adjustedSunrise = new Date(new Date(sunrise).getTime() + offsetMs);
    sample.data.surveyEndTime = timeFormat.format(adjustedSunrise);

    // trap emptying time defaults to sunrise

    sample.data[trapEmptyingTimeAttr.id] = sample.data.surveyEndTime;
  }
};

const getSetEndWeather = (sample: Sample) => async () => {
  if (!device.isOnline) return;
  const location = getTrapLocation(sample);
  if (!location) return;

  const datePart = sample.data[surveyEndDateAttr.id]; // YYYY-MM-DD
  const timePart = sample.data.surveyEndTime; // HH:mm
  const time = `${datePart}T${timePart}`; // no timezone suffix (Z or +02:00), so JS interprets it as local time

  const weatherValues = await fetchHistoricalWeather(location, time);

  assignIfMissing(sample, 'temperatureEnd', weatherValues.temperature);
  assignIfMissing(sample, 'directionEnd', weatherValues.windDirection);
  assignIfMissing(sample, 'windEnd', weatherValues.windSpeed);
  assignIfMissing(sample, 'cloudEnd', weatherValues.cloud);
};
const getHasEndTimeAndLocation = (sample: Sample) => () =>
  !!sample.data.surveyEndTime && !!getTrapLocation(sample);

const getSetStartWeather = (sample: Sample) => async () => {
  if (!device.isOnline) return;

  const location = getTrapLocation(sample);
  if (!location) return;

  const datePart = sample.data.date; // YYYY-MM-DD
  const timePart = sample.data.surveyStartTime; // HH:mm
  const time = `${datePart}T${timePart}`; // no timezone suffix (Z or +02:00), so JS interprets it as local time

  const weatherValues = await fetchHistoricalWeather(location, time);

  assignIfMissing(sample, 'temperature', weatherValues.temperature);
  assignIfMissing(sample, 'direction', weatherValues.windDirection);
  assignIfMissing(sample, 'wind', weatherValues.windSpeed);
  assignIfMissing(sample, 'cloud', weatherValues.cloud);
};

const getHasStartTimeAndLocation = (sample: Sample) => () =>
  !!sample.data.surveyStartTime && !!getTrapLocation(sample);

const getMoonPhase = (date: Date, isSouthernHemisphere: boolean) => {
  const LUNAR_MONTH = 29.530588853;
  const getLunarAge = () => {
    const normalize = (value: number) => {
      value -= Math.floor(value);

      if (value < 0) value += 1;
      return value;
    };
    const getJulianDate = () => {
      const time = date.getTime();
      const tzoffset = date.getTimezoneOffset();

      return time / 86400000 - tzoffset / 1440 + 2440587.5;
    };

    const percent = normalize((getJulianDate() - 2451550.1) / LUNAR_MONTH);
    const age = percent * LUNAR_MONTH;
    return age;
  };

  const age = getLunarAge();

  if (!isSouthernHemisphere) {
    if (age < 1.84566) return 'New';
    if (age < 5.53699) return 'Waxing crescent';
    if (age < 9.22831) return 'First quarter';
    if (age < 12.91963) return 'Waxing gibbous';
    if (age < 16.61096) return 'Full';
    if (age < 20.30228) return 'Waning gibbous';
    if (age < 23.99361) return 'Last quarter';
    if (age < 27.68493) return 'Waning crescent';
  } else {
    if (age < 1.84566) return 'New';
    if (age < 5.53699) return 'Waning crescent';
    if (age < 9.22831) return 'Last quarter';
    if (age < 12.91963) return 'Waning gibbous';
    if (age < 16.61096) return 'Full';
    if (age < 20.30228) return 'Waxing gibbous';
    if (age < 23.99361) return 'First quarter';
    if (age < 27.68493) return 'Waxing crescent';
  }

  return 'New';
};

const getSetStartMoonPhase = (sample: Sample) => () => {
  const location = getTrapLocation(sample);
  const isSouthernHemisphere = (location?.latitude ?? 0) < 0;
  const moonPhase = getMoonPhase(
    new Date(sample.data.date ?? ''),
    isSouthernHemisphere
  );

  assignIfMissing(sample, 'moon', moonPhase);
};

const getSetStartMoonEndPhase = (sample: Sample) => () => {
  const location = getTrapLocation(sample);
  const isSouthernHemisphere = (location?.latitude ?? 0) < 0;
  const moonPhase = getMoonPhase(
    new Date(sample.data[surveyEndDateAttr.id]!),
    isSouthernHemisphere
  );
  assignIfMissing(sample, 'moonEnd', moonPhase);
};

const survey: Survey = {
  id: 681,
  name: 'moth',
  label: 'common.mothSurvey',
  webForm: 'enter-moth-trap-records',

  attrs: {
    surveyStartTime: {
      menuProps: { label: 'common.startTime' },
      pageProps: {
        headerProps: { title: 'common.startTime' },
        attrProps: {
          input: 'time',
          info: 'moth.defaultedSunsetTime',
          inputProps: {
            format: { options: { hour: '2-digit', minute: '2-digit' } },
            presentation: 'time',
          },
        },
      },
      remote: { id: 1385, values: backwardsTimeFormat },
    },

    surveyEndTime: {
      menuProps: { label: 'common.endTime' },
      pageProps: {
        headerProps: { title: 'common.endTime' },
        attrProps: {
          input: 'time',
          info: 'moth.defaultedSunriseTime',
          inputProps: {
            format: { options: { hour: '2-digit', minute: '2-digit' } },
            presentation: 'time',
          },
        },
      },
      remote: { id: 1386, values: backwardsTimeFormat },
    },

    [trapEmptyingTimeAttr.id]: trapEmptyingTimeAttr,

    [surveyEndDateAttr.id]: surveyEndDateAttr,

    [useTemporarySiteAttr.id]: { block: useTemporarySiteAttr },

    // start weather
    direction: {
      menuProps: { label: 'common.windDirection', icon: windIcon },
      pageProps: {
        headerProps: { title: 'common.windDirection' },
        attrProps: {
          input: 'radio',
          info: 'common.pleaseSpecifyWind',
          inputProps: { options: windDirectionValues },
        },
      },
      remote: { id: 1763, values: windDirectionValues },
    },

    wind: {
      menuProps: { label: 'common.windSpeed', icon: windIcon },
      pageProps: {
        headerProps: { title: 'common.windSpeed' },
        attrProps: {
          input: 'radio',
          info: 'common.pleaseSpecifyWindSpeed',
          inputProps: { options: windSpeedValues },
        },
      },
      remote: { id: 1767, values: windSpeedValues },
    },

    cloud: {
      menuProps: { icon: cloudyOutline, label: 'common.cloud' },
      pageProps: {
        headerProps: { title: 'common.cloud' },
        attrProps: {
          input: 'slider',
          info: 'common.pleaseSpecifyCloud',
          inputProps: { max: 100, min: 0 },
        },
      },
      remote: { id: 1765 },
    },

    moon: {
      menuProps: {
        icon: moonOutline,
        label: 'moth.moonPhase',
        parse: (moonPhase: string) => <IonImg src={moonIcons[moonPhase]} />,
      },
      pageProps: {
        headerProps: { title: 'moth.moonPhase' },
        attrProps: {
          input: 'radio',
          inputProps: { options: moonPhaseValues },
        },
      },
      remote: { id: 1760, values: moonPhaseValues },
    },

    temperature: {
      menuProps: { icon: thermometerOutline, label: 'common.temperature' },
      pageProps: {
        headerProps: { title: 'common.temperature' },
        attrProps: {
          input: 'radio',
          info: 'common.temperatureRequired',
          inputProps: { options: temperatureValues },
        },
      },
      remote: { id: 1761, values: temperatureValues },
    },

    // end weather
    directionEnd: {
      menuProps: { label: 'common.windDirection', icon: windIcon },
      pageProps: {
        headerProps: { title: 'common.windDirection' },
        attrProps: {
          input: 'radio',
          info: 'common.pleaseSpecifyWind',
          inputProps: { options: windDirectionValues },
        },
      },
      remote: { id: 1764, values: windDirectionValues },
    },

    windEnd: {
      menuProps: { label: 'common.windSpeed', icon: windIcon },
      pageProps: {
        headerProps: { title: 'common.windSpeed' },
        attrProps: {
          input: 'radio',
          info: 'common.pleaseSpecifyWindSpeed',
          inputProps: { options: windSpeedValues },
        },
      },
      remote: { id: 1768, values: windSpeedValues },
    },

    moonEnd: {
      menuProps: {
        icon: moonOutline,
        label: 'moth.moonPhase',
        parse: (moonPhase: string) => <IonImg src={moonIcons[moonPhase]} />,
      },
      pageProps: {
        headerProps: { title: 'moth.moonPhase' },
        attrProps: {
          input: 'radio',
          inputProps: { options: moonPhaseValues },
        },
      },
      remote: { id: 1769, values: moonPhaseValues },
    },

    temperatureEnd: {
      menuProps: { icon: thermometerOutline, label: 'common.temperature' },
      pageProps: {
        headerProps: { title: 'common.temperature' },
        attrProps: {
          input: 'radio',
          info: 'common.temperatureRequired',
          inputProps: { options: temperatureValues },
        },
      },
      remote: { id: 1762, values: temperatureValues },
    },

    cloudEnd: {
      menuProps: { icon: cloudyOutline, label: 'common.cloud' },
      pageProps: {
        headerProps: { title: 'common.cloud' },
        attrProps: {
          input: 'slider',
          info: 'common.pleaseSpecifyCloud',
          inputProps: { max: 100, min: 0 },
        },
      },
      remote: { id: 1766 },
    },

    date: {
      menuProps: { parse: 'date', icon: calendarOutline },
      pageProps: {
        attrProps: {
          input: 'date',
          inputProps: () => ({
            max: () => new Date(),
            label: 'common.date',
            icon: calendarOutline,
            autoFocus: false,
            presentation: 'date',
            locale: appModel.data.language || undefined,
          }),
        },
      },
      remote: dateAttr.remote,
    },

    comment: commentAttrOld,

    recorder: {
      menuProps: { icon: personOutline, label: 'common.recorder' },
      pageProps: {
        headerProps: { title: 'common.recorder' },
        attrProps: {
          input: 'input',
          inputProps: {
            placeholder: 'moth.recorderName',
          },
          info: 'moth.enterRecorderS',
        },
      },
      remote: { id: 127 },
    },
  },

  occ: {
    attrs: {
      taxon: {
        remote: {
          id: 'taxa_taxon_list_id',
          values: (taxon: Taxon) => taxon.warehouseId,
        },
      },

      comment: commentAttrOld,
      identifier: {
        menuProps: { icon: personOutline, label: 'moth.identifier' },
        pageProps: {
          headerProps: { title: 'moth.identifier' },
          attrProps: {
            input: 'input',
            inputProps: {
              placeholder: 'moth.recorderName',
            },
            info: 'moth.enterRecorderS',
          },
        },
        remote: { id: 18 },
      },

      count: {
        remote: { id: 133 },
      },

      'count-outside': {
        remote: { id: 898 },
      },

      [dissectionAttr.id]: {
        block: dissectionAttr,
        remote: { id: 1291 },
      },
    },

    verify(attrs) {
      const occurrenceSchema = z
        .object({
          count: z.number(),
          'count-outside': z.number(),
        })
        .refine(
          val => val.count + val['count-outside'] > 0,
          'moth.countSumMust'
        );

      return occurrenceSchema.safeParse(attrs).error;
    },

    create({ taxon, identifier, photo }) {
      const occ = new Occurrence({
        attrs: {
          count: 1,
          'count-outside': 0,
          identifiedViaDissection: false,
          taxon,
          identifier,
        },
      });

      if (photo) occ.media.push(photo);

      return occ;
    },

    modifySubmission(submission: Submission, occ: Occurrence) {
      const classifierSubmission = occ.getClassifierSubmission();
      if (!classifierSubmission) return submission;

      return {
        ...submission,
        ...classifierSubmission,
        values: { ...submission.values, ...classifierSubmission.values },
      };
    },
  },

  verify: attrs =>
    z
      .object({
        locationId: z.string().optional(),
        enteredSref: z.string().optional(),
      })
      .refine(
        value => !!value.locationId || !!value.enteredSref,
        'common.locationMissing'
      )
      .safeParse(attrs).error,

  create({ recorder, surveyId, surveyName }) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const sample = new Sample({
      metadata: {
        surveyId: surveyId || survey.id,
        survey: surveyName || survey.name,
      },
      data: {
        surveyId: surveyId || survey.id,
        date: dateFormatISO.format(yesterday),
        enteredSrefSystem: 4326,
        training: userModel.data.training === true,
        inputForm: survey.webForm,
        locationId: undefined,
        recorder,
        [appVersionAttr.id]: config.version,
        [surveyEndDateAttr.id]: dateFormatISO.format(new Date()),
      },
    });

    when(
      () => !!sample.data.locationId || !!sample.data.enteredSref,
      getSetDefaultTime(sample)
    );

    when(getHasStartTimeAndLocation(sample), getSetStartWeather(sample));
    when(getHasStartTimeAndLocation(sample), getSetStartMoonPhase(sample));

    when(getHasEndTimeAndLocation(sample), getSetEndWeather(sample));
    when(getHasEndTimeAndLocation(sample), getSetStartMoonEndPhase(sample));

    return sample;
  },
};

export default survey;

export type Data = {
  wind: string | null;
  direction: string | null;
  cloud: number | null;
  temperatureEnd: number | string | null;
  directionEnd: string | null;
  windEnd: string | null;
  cloudEnd: number | null;
  moon?: string;
  moonEnd?: string;
  [trapEmptyingTimeAttr.id]?: string;
  [surveyEndDateAttr.id]?: string;
  [tempMothTrapTypeAttr.id]?: string;
  [tempMothTrapOtherTypeAttr.id]?: string;
  [tempMothTrapLampsAttr.id]?: string[];
};

const UNKNOWN_SPECIES: Record<string, Taxon> = {
  en: {
    warehouseId: 538737,
    taxonGroupId: 260,
    commonName: 'Unknown',
    scientificName: 'Unknown',
    preferredId: 538737,
    foundInName: 'commonName',
  },
  nlNL: {
    warehouseId: 541352,
    commonName: 'Onbekend',
    scientificName: 'Unknown',
    taxonGroupId: 260,
    preferredId: 538737,
    foundInName: 'commonName',
  },
};

export const getUnknownSpecies = () =>
  UNKNOWN_SPECIES[appModel.data.language || 'en'] || UNKNOWN_SPECIES.en;
