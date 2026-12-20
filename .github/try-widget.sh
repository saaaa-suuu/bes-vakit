#!/bin/bash
# Puts the widget on the home screen of a virtual phone and checks that it moves on when a prayer time starts
APP=io.github.saaaa_suuu.besvakit
shot() { adb exec-out screencap -p > "$1.png"; }
tap() { # tap the first button whose text matches
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null
  adb pull /sdcard/ui.xml "ui-$2.xml" > /dev/null
  local b; b=$(tr '>' '\n' < "ui-$2.xml" | grep -iE "text=\"($1)\"" | grep -i "Button" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr -c '0-9' ' ')
  [ -n "$b" ] || { echo "button not found: $1"; return 1; }
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
adb install BesVakitWidget.apk
adb shell am start -W -n $APP/.MainActivity
sleep 8; shot app
tap "Widget.*ekle" app; sleep 4; shot ask
tap "Add automatically|Add to home screen" ask || true; sleep 3
adb shell input keyevent HOME; sleep 4; shot home
adb shell dumpsys appwidget | grep -A4 "$APP" > appwidget.txt
# 08:40:30 in Den Haag; the sun rises at 08:41, so the highlight has to move from sunrise to öğle
adb root; sleep 5; adb wait-for-device
adb shell settings put global auto_time 0
adb shell date 122007402026.30
sleep 15; shot before; adb shell date > clock.txt
sleep 40; shot after; adb shell date >> clock.txt
# The longest names, on the home screen
adb shell am start -W -n $APP/.MainActivity; sleep 3
tap "English" english; sleep 2; adb shell input keyevent HOME; sleep 4; shot english
adb logcat -d > log.txt
if grep -A3 "FATAL EXCEPTION" log.txt | grep -q "$APP"; then echo "The app crashed"; exit 1; fi
