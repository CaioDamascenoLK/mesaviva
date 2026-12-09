#!/usr/bin/env bash
# Gera public/sons/ a partir do FluidR3_GM (gleitz/midi-js-soundfonts, CC BY 3.0).
# Pega uma nota a cada 3 semitons de cada instrumento (o resto o app afina na hora)
# e converte pra mono 48 kbps pra ficar leve no celular.
# Uso: scripts/preparar-sons.sh /caminho/do/midi-js-soundfonts
set -euo pipefail
SRC="$1/FluidR3_GM"; OUT="$(cd "$(dirname "$0")/.." && pwd)/public/sons"
NOMES=(C Db D Eb E F Gb G Ab A Bb B)
# instrumento  nota-mais-grave  nota-mais-aguda (MIDI)
INSTR="
contrabass 28 64
cello 36 76
viola 48 84
violin 55 96
tremolo_strings 36 88
pizzicato_strings 36 84
string_ensemble_1 36 90
choir_aahs 45 84
voice_oohs 48 84
timpani 36 60
taiko_drum 36 60
orchestral_harp 36 96
french_horn 41 77
trombone 40 72
flute 60 96
oboe 58 91
acoustic_guitar_nylon 40 84
fiddle 55 90
celesta 60 96
music_box 60 96
pad_2_warm 36 84
church_organ 36 84
acoustic_grand_piano 21 108
"
rm -rf "$OUT"; mkdir -p "$OUT"
echo "$INSTR" | while read -r nome lo hi; do
  [ -z "$nome" ] && continue
  mkdir -p "$OUT/$nome"; lista=()
  for ((n=lo; n<=hi; n+=3)); do
    arq="${NOMES[$((n%12))]}$((n/12-1)).mp3"
    [ -f "$SRC/$nome-mp3/$arq" ] || continue
    ffmpeg -nostdin -loglevel error -y -i "$SRC/$nome-mp3/$arq" -ac 1 -b:a 48k "$OUT/$nome/$n.mp3"
    lista+=("$n")
  done
  echo "$nome: ${lista[*]}"
done
