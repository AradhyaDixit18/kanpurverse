# Story campaign: Kanpur Chronicles

**Premise:** Kanupriya "Tommy" comes home to find a con man, Lalten Seth, selling forged Ganga Mela passes and a fake "Golden Laddoo Lottery". He spreads a rumour that the mela is cancelled so he can take the money and buy up the ghat stalls. Every person, shop and event in the story is fictional. Sunehri Mithai is an invented shop. No real sweet shop, trader, official or family is shown or implied to be involved in wrongdoing.

| # | Chapter | Giver | What is played |
|---|---|---|---|
| 1 | The Return to Kanpur / कानपुर वापसी | Babloo | Chai at Munna's, a walk through the chowk, a photograph of the Seth's poster |
| 2 | Laddoo Ka Chakkar / लड्डू का चक्कर | Babloo | The sweet shop and a chase through the lanes |
| 3 | Mall Road Trouble / मॉल रोड पे बवाल | Raju Auto | Tear down the posters, catch the boy who pastes them |
| 4 | Railway Run / रेलवे रन | Singh Saheb | Wait at the level crossing, open the crate at Kanpur Central, fight off the Seth's men |
| 5 | Naveen Market Mystery / नवीन मार्केट का राज़ | Gupta ji | Search for clues, slip past two watchmen at Lal Imli, find the printing press |
| 6 | Ganga Ghat / गंगा घाट | Munna | Row out on Moti Jheel, photograph the mela stage at Parmat Ghat |
| 7 | The City in Danger / शहर ख़तरे में | Singh Saheb | Take the testimony, fight, chase the courier's van from Green Park to Phool Bagh |
| 8 | The Final Chapter / आख़िरी अध्याय | Babloo | The sealed laddoo, the witness, the evidence on the big screen, a boat chase down the Ganga |

What each step asks for is in `packages/shared/src/steps.ts`; the components that run it are `apps/web/src/game/Stage*.tsx`.

**Climax:** on mela night, Tommy collects the sealed laddoo, gets ahead of the Seth's courier at Kanpur Central, brings Gupta ji as a witness and plays the evidence on the mela screen at Parmat Ghat. The Seth runs for the river, is caught, and the mela goes ahead. Every finale stop is a place visited in an earlier chapter (enforced by a test). The credits roll after the closing cutscene, then free roam continues.

**Systems:** each chapter is a normal `MissionDef`, so checkpoints, timers, failure, rewards, autosave and Continue all work the same way. Chapters unlock in order (`storyUnlocked`). The 23 side missions open after Chapter 2. Opening and closing scenes are filmed on the spot by `Director.tsx`: Space goes on, Esc skips. Mission timers and controls pause during cutscenes. Replaying a chapter pays 25% and skips the outro.

**Tests:** `tests/story.test.ts` plays all eight chapters end to end in the runtime, with scenes, timers, saving and the credits. `tests/chase.test.ts` covers the rules of chases, watchmen and street cricket. They check the rules, not how it feels to play.
