# Промпт для 3D-ролика с котом Oki

Шутка ролика простая. Человек говорит слово с акцентом, и на кота падает то, что вышло. Хотел think, сказал sink, прилетела раковина.

В папке уже лежит все, что нужно загрузить в видеомодель:

- `cat/` кот с четырех сторон и шесть его лиц
- `frames/` первый и последний кадр каждой сцены, без подписей

Сами промпты на английском, так модели понимают точнее. Копируй целиком.

## Настройки

- Формат 9:16, 1080×1920, 30 кадров в секунду.
- Звук включи, музыку выключи. Музыку и подписи ставь при монтаже, модели портят текст.
- Делай 3 или 4 варианта и бери лучший.
- Запускай в личном аккаунте.
- Если в сервисе картинки называются не `@Image1`, замени на его название.

## 1. Весь ролик одним промптом

Подходит моделям, которые делают 30 секунд за раз и берут несколько картинок. По обзору от 8 декабря это Seedance 2.5, Kling 4.0 и HappyWan. Самый быстрый путь, но кот может поплыть между сценами.

Загрузи по порядку:

1. `frames/1-start.jpg`
2. `cat/front.jpg`
3. `cat/faces.jpg`
4. `frames/1-end.jpg`
5. `frames/2-end.jpg`
6. `frames/3-end.jpg`
7. `frames/5-end.jpg`

```
FORMAT
Vertical 9:16, 30 seconds, six shots with hard cuts, one continuous joke that gets bigger each time.

REFERENCES
@Image1 is the first frame of the video: place, light and framing.
@Image2 defines the cat's body, colours and proportions only. Do not copy its plain background or pose.
@Image3 defines the cat's faces: calm, unimpressed, horrified, tongue between teeth, laughing, begging.
@Image4 shows how the washbasin sits on the cat's head.
@Image5 shows the plastic vet cone around his neck.
@Image6 shows the whale lying on the cat, with only his head sticking out.
@Image7 shows the golden light and the flight.

STYLE
High-end 3D animated feature film. Rounded toy-like shapes, short dense plush fur, glossy porcelain and chrome, soft morning sun with long soft shadows, shallow depth of field, natural motion blur. Classic slapstick timing: calm, sudden heavy hit, long silent stare. The humour is that the cat barely reacts.

CHARACTER
A small orange plush cat standing upright on two short legs. Very big wide head, small triangular ears, three short cream stripes on the forehead, thick short dark brown eyebrows, almond eyes with big brown irises, tiny dark nose, thin line mouth. Cream oval belly, cream spiral on each knee, round paws without fingers, thick orange tail. No whiskers, no clothes.

PLACE
A sandy path with small pebbles through a bright green meadow full of tulips and daisies. A white Kazakh yurt with a red ornament band stands on the left. Dark green fir trees, pale violet snow mountains, clear blue sky.

TIMELINE
0-5s: Big glossy toy letters THINK float above the cat. He waves at the camera. The letters TH fall out and a red S slams into their place, so the word reads SINK. He hears a whistle and looks up. A heavy white washbasin with a chrome tap drops straight onto his head, squashes him for a moment and stays there. Dust and tulip petals burst out in a ring. He stares into the camera with half-closed eyes. One drop of water falls from the basin onto his nose.
5-10s: Same cat, washbasin still on his head. The letters WET turn into VET. The camera rushes into his face: huge eyes, open mouth, paws on his cheeks. A transparent plastic vet cone with a blue rim slams down around his neck. Same unimpressed stare.
10-17s: Washbasin and cone still on. The letters VEIL turn into WHALE. A round shadow grows over the grass. He slowly looks up, takes out a tiny red and white umbrella and opens it. A gigantic cute blue whale lands on him belly first. The ground jumps, the grass lies flat in a ring, washbasin and cone fly off to the sides. The whale wobbles like jelly, opens its eyes, smiles and spouts water. Only the cat's head sticks out from under it. He raises a small white flag.
17-21s: Close-up, a cross of two plasters on his cheek. He points at his mouth with one paw, puts the tip of his tongue between his teeth and blows. Small white letters TH fly out like soap bubbles. Golden letters THINK appear above him with sparkles. He throws both paws up and laughs with his eyes shut.
21-25s: Golden evening light, side view. He takes off and flies from left to right like a small superhero, paws first, in front of a huge low sun, over the washbasin standing on the path, and grabs a big gold coin.
25-30s: Morning light again. He stands on the path, presses both paws together and begs the camera with huge wet eyes. The falling whistle is heard again. A round shadow grows around his feet. His ears go down and he slowly looks up. Cut before anything lands.

CAMERA
Eye level of the cat, he stays in the middle of the frame. Locked before every hit, one short hard shake on the hit, then a slow push in on his face. In the flight shot the camera runs alongside him.

CONTINUITY
The washbasin stays on his head from the first hit until the whale lands. The cone stays on from the second hit until the whale lands. The plasters stay on his cheek from the close-up to the end.

AUDIO
A confident young man off screen speaks English with a strong Russian accent, one line per shot: "I sink... my English is perfect." "It is so vet." "A white whale." In the close-up a clear voice says "think".
SFX: falling slide whistle, heavy ceramic clonk, one water drop, plastic snap, tiny umbrella pop, enormous soft thud, rubber squeak, water spout, bright chime, coin ding.
MUSIC: none.

CONSTRAINTS
One cat only. No extra fingers, no whiskers, no clothes, no change of fur colour. No blood, no pain. No subtitles, no captions, no logos, no other text than the toy letters.
```

## 2. По сценам

Надежнее. Каждая сцена это отдельная генерация на 4-8 секунд, потом склейка. Подходит любой модели, которая берет первый и последний кадр, в том числе Veo.

Для каждой сцены загрузи `N-start.jpg` как первый кадр, `N-end.jpg` как последний и `cat/front.jpg` как референс кота. В начало вставь общий блок, под него блок сцены.

Если модель не берет референс вместе с двумя кадрами, хватит двух кадров. Тогда сотри из общего блока предложение про `@Image3`.

### Общий блок

```
@Image1 is the first frame. @Image2 is the last frame. @Image3 defines the cat's body, colours and proportions only, do not copy its background.
High-end 3D animated feature film, rounded toy-like shapes, short dense plush fur, soft sunlight with long soft shadows, shallow depth of field, natural motion blur, slapstick timing with a deadpan hero.
The hero is a small orange plush cat on two short legs: very big wide head, three cream stripes on the forehead, thick short dark brown eyebrows, almond eyes with big brown irises, cream oval belly, cream spiral on each knee, round paws without fingers. No whiskers, no clothes.
Place: sandy path, green meadow with tulips and daisies, white Kazakh yurt on the left, dark fir trees, pale violet snow mountains.
One cat only. No subtitles, no logos, no text except the toy letters that are already in the first frame. No music.
```

### Сцена 1. THINK, SINK, раковина (4 секунды)

```
The cat waves at the camera under big toy letters THINK. The letters TH fall out and a red S slams into their place. A whistle from above: he stops waving, his eyes go up. A heavy white porcelain washbasin with a chrome tap drops straight through the word, knocks the letters apart and lands on his head. He is squashed for a moment, springs back and freezes. Dust and tulip petals burst out in a ring around his feet. He stares into the camera with half-closed eyes. One drop of water falls from the basin.
Camera: locked at the cat's eye level, one short hard shake on the hit, then a slow push in.
Sound: slide whistle going down, heavy ceramic clonk, one water drop. Off-screen male voice, strong Russian accent, confident: "I sink... my English is perfect."
```

### Сцена 2. WET, VET, воротник (4 секунды)

```
The cat stands with the washbasin on his head. Above him the letter W falls out of WET and a V slams in. He understands what is coming: the camera rushes into his face, his eyes become huge with tiny irises, his mouth opens, both paws press his cheeks. Then a transparent plastic vet cone with a blue rim slams down around his neck. The camera is wide again. He stares at us, unimpressed. A drop falls from the basin into the cone.
Camera: one fast push in on the horror, a cut back on the hit, small shake.
Sound: gasp, short whistle, hollow plastic snap, drop. The same voice: "It is so vet." Then, puzzled: "Vhat?"
```

### Сцена 3. VEIL, WHALE, кит (6-8 секунд)

```
The cat wears the washbasin and the cone. The letters VEIL turn into WHALE. A round shadow appears at his feet and slowly grows over the whole meadow. He looks up, takes out a tiny red and white umbrella and opens it above the washbasin. A pause. A gigantic cute blue whale lands on him belly first. The ground jumps, the grass lies flat in a ring, petals fly, the washbasin and the cone shoot off to both sides. The whale wobbles like jelly, opens its shiny eyes, smiles and spouts water. Only the cat's head and two paws stick out from under the whale's belly. With the same tired face he raises a small white flag.
Camera: slowly pulls back and tilts up while the shadow grows, one very hard shake on the landing, then pushes in on the cat under the whale.
Sound: low rumble, tiny umbrella pop, long falling whistle, enormous soft thud, rubber squeak, water spout, silence. The same voice at the start: "A white whale."
```

### Сцена 4. Урок TH (4 секунды)

```
Close-up. The cat has a cross of two plasters on his cheek. He points at his mouth with one paw, puts the tip of his tongue between his teeth and blows steadily. Small white letters TH fly out of his mouth like soap bubbles. Then golden letters THINK pop up above him one by one with sparkles. He throws both paws up and laughs with his eyes shut, petals fall around him.
Camera: close at first, a quick pull back when the gold letters appear.
Sound: a long soft "th" breath, a clear voice says "think", bright chime, happy laugh.
```

### Сцена 5. Полет (4 секунды)

```
Golden evening light, side view. The cat pushes off the ground and flies from left to right like a small superhero, both paws forward, tail trailing, laughing. He passes in front of a huge low sun, leaves a trail of golden sparkles, flies over the white washbasin standing on the path under a dark sign SINK, and grabs a big gold coin.
Camera: runs alongside him low over the grass, flowers rush past in the foreground.
Sound: whoosh, wind, laugh, coin ding with a sparkle.
```

### Сцена 6. Телефон с игрой (4 секунды)

Экран телефона модель не поймет. Пусть он стоит как на картинке, а сверху при монтаже наложи запись настоящей игры.

```
A phone as tall as a tree stands on the path. The cat hangs on its top edge with both paws, looks down at the screen with big curious eyes, tilts his head and taps the glass. The picture on the phone screen stays exactly as in the first frame.
Camera: slow orbit from right to left with a very small push in.
Sound: soft tap on glass, birds.
```

### Сцена 7. Финал и петля (4 секунды)

```
The cat presses both paws together and begs the camera with huge wet eyes. The falling slide whistle is heard again. A round shadow appears around his feet and grows. His ears go down, he slowly looks up. The shot ends before anything lands.
Camera: locked, very slow push in.
Sound: birds, then the slide whistle going down, cut off.
```

Последний кадр ведет к первому, поэтому ролик крутится по кругу. В ТикТоке это дает досмотры.

## 3. Кот как 3D-модель

Нужна, если захотим поставить объемного кота в саму игру. Загрузи в сервис «картинка в 3D» четыре вида из `cat/`: `front.jpg`, `left-side.jpg`, `back.jpg`, `right-side.jpg`. Руки на них уже отведены от тела, так скелет встает без складок.

```
Stylised cartoon cat mascot, full body, standing on two legs in an A-pose with arms away from the body. Very big wide head (almost half of the height), small triangular ears, no neck, short rounded body, round paws without fingers, short thick legs, thick tail curved up behind the back and not touching it. Smooth clean toy surface, fur only as a soft texture, not as separate strands. Orange body, three cream stripes on the forehead, cream oval belly, cream spiral on each knee. Eyes, eyebrows, nose and mouth are flat painted details, not carved. Mouth closed. Symmetrical body, even studio light, no shadows baked into the texture, no base, no props.
```

- Для сайта: квадратная сетка, 15-20 тысяч граней, текстура 1024 или 2048, файл GLB до 3 МБ.
- Кости: таз, грудь, голова, руки, ноги, хвост из четырех частей, оба уха.
- Движения: стоит, бежит, летит, получил по голове, лежит плашмя, радуется.
- Проверь сразу: полоски на лбу три, на коленях спирали, на лапах нет пальцев, хвост не прирос к спине.

## 4. Игра в 3D

Один кадр, как будто идет настоящая игра. Подойдет для второго ролика. Загрузи `frames/5-start.jpg` как первый кадр и `cat/front.jpg` как кота.

```
FORMAT: vertical 9:16, 10 seconds, one continuous shot, looks like gameplay of a premium 3D mobile runner.
@Image1 is the first frame. @Image2 defines the cat only.
The small orange plush cat runs along a sandy path from left to right, seen from the side. The camera keeps him in the left third of the frame. A white washbasin under a dark sign SINK comes towards him.
0-4s: he runs with short quick steps, ears bouncing, sees the washbasin and gets nervous.
4-8s: a big friendly sun with a face says "think". A golden wave runs through the grass, the cat takes off, flies over the washbasin with both paws forward and collects three gold coins in an arc.
8-10s: he lands softly in a puff of dust, looks at the camera and winks, then keeps running.
Style: high-end 3D animation, bright toy colours, golden evening light, soft shadows, natural motion blur.
Sound: light footsteps, whoosh, three rising coin dings, soft landing.
No interface, no buttons, no subtitles, no logos.
```

## Подписи для монтажа

Белый жирный текст с темной обводкой, верхняя треть кадра. Ниже 1450 пикселей ничего не ставь, там кнопки ТикТока.

| Сцена | Подпись |
|---|---|
| 1 | Этот кот страдает из-за твоего акцента |
| 1, после удара | sink = раковина |
| 2, после удара | vet = ветеринар |
| 3, после удара | whale = кит |
| 4 | th = язык между зубами |
| 5 | Сказал чисто и кот летит |
| 6 | Скажи вслух и кот полетит |
| 7 | Спаси кота от своего акцента, ниже ссылка lip-check.vercel.app |

## Как выбрать дубль

- Кот тот же самый: три полоски, спирали на коленях, без усов и пальцев.
- После удара он молчит и смотрит в камеру хотя бы секунду. Без паузы не смешно.
- Предмет тяжелый: кот сплющился, земля дрогнула, полетели лепестки.
- Буквы читаются. Если модель их ломает, убери буквы из промпта и поставь слово при монтаже.
- Раковина не исчезает с головы между сценами.

## Откуда правила

Длину роликов и число картинок взял из [обзора видеомоделей от 8 декабря 2026](https://pctechmag.com/2026/12/happywan-vs-seedance-2-5-vs-kling-4-0-vs-veo-3-1-which-ai-video-model-for-which-shot/), порядок частей из [гида Kapwing по Seedance 2.5](https://www.kapwing.com/resources/how-to-prompt-seedance-2-5-a-guide-for-ai-video-creators/). Сам промпты в платных моделях не прогонял, поэтому первые дубли покажут, что подправить.
