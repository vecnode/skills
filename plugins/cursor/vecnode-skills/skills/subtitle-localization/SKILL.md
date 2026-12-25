---
name: subtitle-localization
description: Create, translate and deliver subtitles as SRT or WebVTT. Covers cue timing, reading speed, line length, speaker labels, meaning-preserving localization, bilingual review, stream mapping, soft subtitles and burn-in checks.
whenToUse: Use when a video needs captions or translated subtitles, when existing subtitle timing or line breaks need review, or when choosing between sidecar, soft-muxed and burned-in captions.
---

# Subtitle localization

This is the companion to `ffmpeg-cli` and `ffprobe-cli` for the text and timing
layer of video. `ffprobe-cli` tells you what streams exist; `ffmpeg-cli` maps,
muxes or burns them; this skill decides what the cues should say and whether the
result is readable. Translation is not a word-for-word replacement of a finished
subtitle line.

## 1. Inspect the media and existing text

Read the actual media facts before timing anything: duration, frame rate, audio
streams, subtitle streams, languages and default flags. Use `media_probe` or the
`ffprobe-cli` recipe. Run any ffmpeg step through `media_run` with its argv
**array**, never a shell string. Extract an existing subtitle stream only into a new file;
do not overwrite the source video or silently drop other subtitle/audio tracks
when remuxing.

If source captions exist, inspect their encoding (UTF-8 is safest), timing base,
cue count and formatting. If there are no captions, create a source-language
transcript aligned to audible speech. For long videos, work in timestamped
passages with overlap so cue boundaries do not drift. Check whether the video
already has burned-in text; subtitles cannot replace localized on-screen titles
unless the video is re-authored.

## 2. Build readable cues

Start from speech, not from sentence punctuation alone:

- keep each cue on screen for its complete spoken span; do not let consecutive
  cues overlap unless the format and player clearly handle it;
- split at natural phrase boundaries (clause, breath, punctuation). Do not split a
  name, number, unit or multi-word technical term across cues when avoidable;
- use at most two lines per cue. Latin scripts usually read best around 42
  characters per line; right-to-left and CJK scripts have different comfortable
  widths, so check in the actual player;
- keep reading speed reasonable (roughly 17-20 characters per second for adult
  Latin text is a starting guide, not a law). Shorten filler before squeezing the
  timing. Never shorten a number, negation or safety instruction;
- leave a small gap between cues when the eye needs it, and make a single-word
  flash cue long enough to read;
- include speaker labels, `[music]`, `[applause]` and other meaningful sound
  descriptions for SDH parity when the brief asks for captions, not just a
  transcript.

Write the source captions first and proof them against the audio. A syntactically
valid SRT with lines appearing before the words are spoken is still wrong.

## 3. Localize meaning, not line breaks

Translate the approved source cues into the target language, working unit by
unit with the surrounding scene in view. Preserve names, numbers, units, UI
commands, product terms and intentional repetition. Use the project's glossary
or the user's preferred terminology; if none is supplied, state the choices
that affect meaning.

Do not import source-language word order, idioms or line breaks into the target
language. Rewrite each cue as natural target-language speech, then re-split it
for the target script. Translation can change line length and reading speed, so
retime and reline after translating; do not assume the source cue lengths fit.
Keep register and character voice consistent across speakers. For ambiguous
dialogue, preserve the ambiguity or flag two options; do not invent a confident
translation.

For subtitles only, translate speech-related captions. Do not translate every
on-screen sign or slide unless the request includes on-screen text. For dubbing
or bilingual deliverables, keep source and target cues on separate tracks or
clearly separated files and state which is which.

## 4. Validate the subtitle file

Before delivery check:

1. **Syntax:** valid cue numbering/identifiers, `HH:MM:SS,mmm` for SRT or
   `HH:MM:SS.mmm` for WebVTT, a `WEBVTT` header for VTT, blank separators and
   UTF-8 encoding. Parse the file with a real parser when available; do not rely
   only on visual inspection.
2. **Timing:** cues are sorted, no unintended overlap, no negative/out-of-range
   times, last cue ends at or before the media duration, and no cue is unreadably
   brief.
3. **Content:** no dropped or duplicated cue, line breaks are reasonable, speaker
   labels and sound descriptions survived translation, and terms match the
   glossary.
4. **Visual check:** render several cues in a real player or burn a short sample
   at the target resolution. Check long lines, subtitle safe areas, contrast,
   color, right-to-left rendering and whether native UI chrome covers the text.
5. **File inventory:** report output file names, language tags, cue counts and any
   lines marked for review. Keep the source transcript and translation script in
   the project if they help future updates.

Example source shape for a sidecar WebVTT:

```text
WEBVTT

00:00:01.000 --> 00:00:03.200
Welcome to the walkthrough.
```

## 5. Deliver as sidecar, soft track or burn-in

Prefer a sidecar `.srt`/`.vtt` with a language-tagged filename for easy edits and
accessibility. When the player needs embedded captions, use `ffmpeg-cli` to mux a
soft subtitle stream while mapping all intended audio, video and existing subtitle
streams; mark the language and default disposition deliberately. Container/codec
compatibility matters: WebVTT is natural in WebM, while MP4 uses its own text
subtitle format rather than accepting every WebVTT/SRT file unchanged.

Burn-in is for a platform that cannot render a sidecar or embedded track, or for a
short preview. Burn a reviewed subtitle file rather than a raw transcript, keep
the original clean video, use the platform's safe area and choose font size,
outline/background and placement for the target viewport. Verify the encoded
frames because styling that works in one player can clip in another.

Report whether subtitles are sidecar, soft-muxed or burned in; the target
language(s); timing/reading-speed caveats; and any cues still needing human
review. Do not present machine translation as a certified translation.
