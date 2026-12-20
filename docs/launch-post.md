# Lip Check: тексты к запуску

Ролик: `video/out/lip-check-launch-en.mp4` (X) и `video/out/lip-check-launch-ru.mp4` (Instagram, Telegram, VK).
Оба 16:9, 43 секунды. Как пересобрать, написано в [README](../README.md#видео).

Публично говорим о том, что продукт делает: смотрит на губы и показывает момент ошибки. Проценты точности не
называем, пока модель не проверена на видео наших учеников (см. [eval/README.md](../eval/README.md)).

## X, EN

Пост с роликом:

> AI can read lips now.
>
> We pointed it at your accent.
>
> Lip Check by Oki watches your lips while you say three words and shows the exact moment "well" turns into "vell".
>
> 30 seconds, in your browser. The video never leaves your phone.
>
> Try it: {link}

Ответы в треде:

> 2/ Why lips: the sounds that give a Russian or Kazakh accent away in English (W, V, TH) are made with the lips and
> teeth. You can't hear yourself make them wrong, but you can see it.

> 3/ How: face landmarks → 21 lip measurements → a small classifier trained on an open audio-visual corpus.
> All of it runs on the device.

> 4/ You get a score, a 9:16 clip of your own lips with the verdict, and a link that dares a friend to beat it.
> Oki teaches the fix.

## Instagram / Telegram, RU

> AI научился читать по губам. Мы направили его на твой акцент.
>
> Lip Check от Oki смотрит на губы, пока ты говоришь три слова, и показывает момент, где «well» превращается в «vell».
>
> 30 секунд прямо в браузере. Видео не уходит с телефона.
>
> Пройди и брось вызов другу: {ссылка}

Для сторис: первый кадр ролика (WELL → VELL) и стикер-ссылка «Проверить акцент».

## Перед публикацией

- `{link}`: адрес, где будет лежать приложение. Камера в браузере телефона работает только по HTTPS.
- Подключить отправку событий в аналитику. Сейчас воронка считается только на устройстве (экран `#/funnel`).
  Затем добавить UTM-метки, чтобы разделить источники: `?utm_source=x`, `?utm_source=instagram`.
- Для Reels и TikTok нужен вертикальный монтаж 9:16. Сейчас его нет: сцены свёрстаны под 16:9.
