import type Occurrence from 'models/occurrence';

export default function mergeOccurrenceData(
  target: Occurrence,
  source: Occurrence
) {
  target.data.count = (target.data.count || 0) + (source.data.count || 0);
  target.data['count-outside'] =
    (target.data['count-outside'] || 0) + (source.data['count-outside'] || 0);
  target.data.identifiedViaDissection ||=
    source.data.identifiedViaDissection ?? false;

  while (source.media.length) {
    target.media.push(source.media.pop()!);
  }
}
