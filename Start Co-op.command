#!/bin/sh
# Open the game from this folder, even when Finder launches us elsewhere.
fail() {
  printf '%s\n' "$1"
  if [ -t 0 ]; then
    printf 'Press Return to close this window. '
    read -r reply
  fi
  exit 1
}

case "$0" in
  */*) cd -P -- "${0%/*}" || fail 'Could not open the game folder.' ;;
esac
if [ ! -f ./server.cjs ] || [ ! -f './The Earth Is Cake - True Scale.html' ]; then
  fail 'Unzip the whole Play Together folder and keep its files together.'
fi

for runtime in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node /Applications/ChatGPT.app/Contents/Resources/node; do
  if [ -f "$runtime" ] && [ -x "$runtime" ]; then
    "$runtime" ./server.cjs --lan --open
    status=$?
    case "$status" in
      0|130) exit 0 ;;
      *) fail 'Could not start co-op. Check the message above.' ;;
    esac
  fi
done
fail 'The host needs Node.js to run co-op. You can still open the HTML file to play solo.'
