# 해저 탐험 — 생물 소리 출처

녹음 원본은 Wikimedia Commons에서 받았다. 가공은 공통으로: 구간 자르기, 모노,
앞 0.05초·뒤 0.15초 페이드, 피크 정규화(-1dBFS 부근), 16bit WAV 저장.
(이 PC에 mp3 인코더가 없어 정글과 달리 WAV로 저장했다.)
가공한 파일은 각 원본과 같은 라이선스를 따른다.

| 생물 | 파일 | 원본 | 작자 | 라이선스 | 사용 구간 |
|---|---|---|---|---|---|
| 돌고래 | dolphin.wav (44.1kHz) | [161691 felixblume dolphin-screaming-underwater-in-caribbean-sea-mexico.wav](https://commons.wikimedia.org/wiki/File:161691_felixblume_dolphin-screaming-underwater-in-caribbean-sea-mexico.wav) | Felix Blume (freesound.org/people/felix.blume) | CC0 | 38.4–40.9초 |
| 혹등고래 | whale.wav (22.05kHz) | [Humpbackwhale2.ogg](https://commons.wikimedia.org/wiki/File:Humpbackwhale2.ogg) | Spyrogumas | CC0 | 6.5–9.7초 |

그 밖의 생물(열대어·거북·게·해마·문어·가오리·상어·해파리·아귀), 물속 앰비언트, 프로펠러,
집게, 수집, 소용돌이 소리는 Web Audio로 합성한다(`sounds.js`).

라이선스: [CC0](https://creativecommons.org/publicdomain/zero/1.0/)
