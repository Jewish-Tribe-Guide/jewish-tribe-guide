"use client";

import { useState } from "react";
import EruvMap from "./EruvMap";
import { readMapLine, type MapNote } from "@/lib/eruvFieldTypes";
import { useEruvMaps, useEruvStatuses } from "@/lib/useEruvStatuses";
import { isEruv } from "@/lib/eruv";
import { useCommunityPlace, useCommunitySlug } from "@/lib/communityContext";
import { editorFieldLabel, editorInputClass } from "./editorParts";

/** A visitor's Map in Edit listing (board G3, Nov 30). The line is the
 *  eruv's own file, so nobody redraws it here: a visitor taps the spot and
 *  says what's wrong, or gives a newer map. Both go to the queue; what of
 *  the map shows stays an admin's (visitorMapLine). An approved note shows
 *  on the map until an admin clears it or the eruv's map changes. */
export function EruvMapInput({
  itemId,
  name,
  initial,
  value,
  onChange,
}: {
  itemId: string;
  name: string;
  initial: unknown;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const community = useCommunitySlug();
  const { center } = useCommunityPlace();
  const live = useEruvStatuses(community);
  const eruv = live?.available
    ? live.eruvim.find((e) => isEruv(e, itemId))
    : undefined;
  const maps = useEruvMaps(
    community,
    !!eruv,
    live?.available ? live.mapsVersion : null,
  );
  const file = eruv ? maps?.get(eruv.id) : undefined;

  const was = readMapLine(initial);
  const sent = readMapLine(value);
  const kept = was?.notes ?? [];
  // What this edit adds, read back from the value so a reopened row shows it.
  const sentNote = (sent?.notes ?? []).find(
    (n) =>
      !kept.some(
        (k) => k.at[0] === n.at[0] && k.at[1] === n.at[1] && k.text === n.text,
      ),
  );
  const [spot, setSpot] = useState<[number, number] | null>(
    sentNote?.at ?? null,
  );
  const [words, setWords] = useState(sentNote?.text ?? "");
  const [url, setUrl] = useState(sent && sent.url !== was?.url ? sent.url : "");

  const send = (next: {
    spot?: [number, number] | null;
    words?: string;
    url?: string;
  }) => {
    const s = next.spot !== undefined ? next.spot : spot;
    const w = next.words ?? words;
    const u = (next.url ?? url).trim();
    const note: MapNote | null =
      s && w.trim()
        ? { at: s, text: w.trim(), on: new Date().toISOString() }
        : null;
    if (!note && (!u || u === was?.url)) return onChange(initial ?? null);
    onChange({
      ...(was ?? {}),
      url: u || was?.url,
      notes: [...kept, ...(note ? [note] : [])],
    });
  };
  const round = (n: number) => Math.round(n * 1e6) / 1e6;

  return (
    <div className="space-y-3">
      {file && eruv && (
        <EruvMap
          eruvim={[{ id: eruv.id, name, tone: "grey", map: file }]}
          you={null}
          fallbackCenter={center}
          onSelect={() => {}}
          focusId={eruv.id}
          onPick={(at) => {
            const p: [number, number] = [round(at[0]), round(at[1])];
            setSpot(p);
            send({ spot: p });
          }}
          picked={spot}
          className="h-56"
        />
      )}
      {file && (
        <div>
          <label htmlFor="eruv-map-note" className={`${editorFieldLabel} mb-0`}>
            Something wrong on the map?
          </label>
          <p className="mb-1.5 text-[0.8125rem] text-muted">
            Tap the place. Then say what’s wrong.
          </p>
          <textarea
            id="eruv-map-note"
            rows={2}
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              send({ words: e.target.value });
            }}
            className={`${editorInputClass} h-auto py-2.5`}
          />
          {words.trim() && !spot && (
            <p className="mt-1 text-[0.8125rem] font-semibold text-red-700">
              Tap the place on the map.
            </p>
          )}
        </div>
      )}
      <div>
        <label htmlFor="eruv-map-url" className={`${editorFieldLabel} mb-1.5`}>
          Or a newer map
        </label>
        <input
          id="eruv-map-url"
          type="url"
          value={url}
          placeholder="A Google My Maps link, or a map file"
          onChange={(e) => {
            setUrl(e.target.value);
            send({ url: e.target.value });
          }}
          className={editorInputClass}
        />
      </div>
    </div>
  );
}
