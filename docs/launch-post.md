# Lip Check: тексты к запуску

Ролик: `video/out/lip-check-launch-en.mp4` (X) и `video/out/lip-check-launch-ru.mp4` (Instagram, Telegram, VK).
Оба 16:9, 40 секунд. Как пересобрать, написано в [README](../README.md#видео).

Публично говорим о том, что продукт делает: слушает звук, смотрит на губы и показывает момент ошибки. Проценты
точности не называем, пока приложение не проверено на записях наших учеников (см. [README](../README.md#насколько-это-точно)).

## X, EN

Пост с роликом:

> AI can hear your accent. Now it can see it too.
>
> Lip Check by Oki listens to three words, watches your lips and shows the exact moment "well" turns into "vell".
>
> English and Spanish. 30 seconds, in your browser. Nothing leaves your phone.
>
> Try it: {link}

Ответы в треде:

> 2/ Why lips: the sounds that give a Russian or Kazakh accent away (W, V and TH in English, V in Spanish) are made
> with the lips and teeth. You can't hear yourself make them wrong, but you can see it.

> 3/ Then you fix it. Five words for your weakest sound, a native voice to copy, your lips live on screen, and a
> before and after at the end.

> 4/ How: face landmarks for the lips, a small neural net for the sound, both trained on open recordings. All of it
> runs on the device.

> 5/ You leave with a card: your own lip print, your score and the character you sound like. Mine is "Movie villain".
> Send it to a friend and dare them to beat it.

## Instagram / Telegram, RU

> AI научился слышать и видеть твой акцент.
>
> Lip Check от Oki слушает три слова, смотрит на губы и показывает момент, где «well» превращается в «vell», а испанский друг в подругу.
>
> Английский и испанский. 30 секунд прямо в браузере, видео и голос не уходят с телефона.
>
> Пройди, получи карточку со своим отпечатком губ и брось вызов другу {ссылка}

Для сторис: первый кадр ролика (WELL → VELL) и стикер-ссылка «Проверить акцент».

## Перед публикацией

- `{link}`: адрес, где будет лежать приложение. Камера в браузере телефона работает только по HTTPS.
- Подключить отправку событий в аналитику. Сейчас воронка считается только на устройстве (экран `#/funnel`).
  Затем добавить UTM-метки, чтобы разделить источники: `?utm_source=x`, `?utm_source=instagram`.
- Для Reels и TikTok нужен вертикальный монтаж 9:16. Сейчас его нет: сцены сверстаны под 16:9.
