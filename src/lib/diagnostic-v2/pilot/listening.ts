import conversationTranscript from "./continue-a-conversation-v1.transcript.json";
import scienceTranscript from "./living-science-exhibit-v1.transcript.json";
import type { ObjectiveForm, Source } from "../types";
import { stimulus } from "./reading";

const license = "https://learningenglish.voanews.com/p/6021.html";
const voa = (page: string, originalAudio: string, transcript: string, credit = "VOA Learning English"): Source =>
  ({ page, originalAudio, transcript, credit, license });
const audio = (part: ReturnType<typeof stimulus>, file: string, source: Source) => {
  const { id, level, questions } = part;
  return { id, level, questions, audio: file, source };
};
const welcome = audio(stimulus("welcome", "A1", "", [
  ["detail", "Which name does the woman give?", ["Marsha", "Jane", "Anna", "Mary"], 2, "The woman introduces herself as Anna."],
  ["detail", "What is new for Anna?", ["Her apartment", "Her car", "Her school", "Her phone"], 0, "Anna says she has a new apartment."],
]), "voa-welcome-v1.mp3", voa("https://learningenglish.voanews.com/a/3111026.html",
  "https://voa-audio.voanews.eu/vle/2016/02/08/49485bf8-4277-47f6-9abe-617ee2473f8c.mp3?download=1",
  "Pete: Hi! Are you Anna?\nAnna: Yes! Hi there! Are you Pete?\nPete: I am Pete.\nAnna: Nice to meet you.\nAnna: Let's try that again. I'm Anna. Nice to meet you.\nPete: I'm Pete. ‘Anna’—is that A-N-A?\nAnna: No. A-N-N-A.\nPete: Well, Anna with two n's, welcome to 1400 Irving Street!\nAnna: My new apartment! Yes!"));

const house = audio(stimulus("house", "A1", "", [
  ["detail", "Which room is Anna in when she first speaks to Marsha?", ["The bedroom", "The kitchen", "The bathroom", "The living room"], 1, "Anna calls to Marsha from the kitchen."],
  ["detail", "Where does Marsha say they relax?", ["In the kitchen", "In the bedroom", "In the bathroom", "In the living room"], 3, "Marsha says they relax in the living room."],
]), "voa-house-v1.mp3", voa("https://learningenglish.voanews.com/a/3168971.html",
  "https://voa-audio.voanews.eu/vle/2016/03/01/ab9c2944-eddc-4806-9296-290bfa8c6ff2.mp3?download=1",
  "Anna: Hello, everyone! Today my friend Marsha is at her friend's house. She says it is beautiful. I want to see this house! Here we are!\nAnna: Marsha, I am in the kitchen! It is a beautiful kitchen!\nMarsha: It is beautiful. We cook in the kitchen.\nAnna: I eat in the kitchen.\nMarsha: We relax in the living room.\nAnna: I relax in the living room. Marsha, let’s go upstairs!\nMarsha: Anna? Where are you?\nAnna: Marsha, I am in the bathroom! I wash in the bathroom.\nMarsha: I am in the bedroom. We sleep in the bedroom.\nAnna: I sleep in the bedroom!"));

const gym = audio(stimulus("directions", "A2", "", [
  ["detail", "What is the gym next to?", ["The garage", "The rooftop", "The mailroom", "The entrance"], 2, "Pete gives the mailroom as the adjacent location."],
  ["main", "What is Anna trying to do during most of the conversation?", ["Find the gym", "Find a letter for Pete", "Find somewhere to park", "Find someone to fix the lift"], 0, "She is following directions to reach the gym."],
]), "voa-gym-v1.mp3", voa("https://learningenglish.voanews.com/a/3225958.html",
  "https://voa-audio.voanews.eu/vle/2016/03/10/66b63229-1dc5-40ab-886d-1f4b891adf6b.mp3?download=1",
  "Anna: Hi there! I’m Anna and I live in Washington, D.C. Every day I learn more about this great city. People in Washington like to work out! Oh, hi, Pete. How’s it going?\nPete: Hi, Anna. It’s going great. How’s it going with you?\nAnna: Things are awesome! Pete, I want to work out. Where is the gym?\nPete: The gym is across from the lounge. It’s next to the mailroom. Go that way.\nAnna: Thanks, Pete!\nPete: No, Anna! Not that way! Go that way!\nAnna: Oh, Pete. This is not the gym.\nPete: That’s right, Anna. This is the mailroom.\nAnna: The gym is across from … what?\nPete: The gym is across from the lounge.\nAnna: Across from the lounge. Right. Thanks!\nAnna: Pete! This is not the gym!\nPete: The gym is across from the lounge. It is behind the lobby.\nAnna: Right. Right. See you.\nPete: See you, Anna!\nAnna: See you.\nPete: See you, Anna.\nAnna: This is not the gym. This is a parking garage.\nAnna: Hello? Pete?\nAnna: This is not a gym. This is a rooftop.\nAnna: Pete! Pete?\nPete: I want to work out too! Join me!\nAnna: I’m good."));

const friday = audio(stimulus("plans", "A2", "", [
  ["cause", "Why can’t Marsha meet on Friday evening?", ["She is visiting her parents.", "She is working at the cinema.", "She is teaching a lesson.", "She is shopping for a game."], 0, "Marsha visits her parents on Friday nights."],
  ["resolution", "How do they finally make time for the film?", ["They meet after the music lesson.", "They go on the day they are talking.", "They agree to meet on Monday.", "They ask a friend to change the film time."], 1, "They decide to go that Saturday and move the errands to Sunday."],
]), "voa-friday-v1.mp3", voa("https://learningenglish.voanews.com/a/3355785.html",
  "https://voa-audio.voanews.eu/vle/2016/06/07/3cb6442c-001f-4fd7-bf37-7507a49e89e4.mp3?download=1",
  "Anna: This city is very interesting, I really like my job, and I have some good friends! Speaking of friends … I see one now! Marsha! Hi!\nMarsha: Hi, Anna. What’s going on?\nAnna: Not much. How about you?\nMarsha: Busy as usual. Hey, do you wanna see a movie with me?\nAnna: Sure! I never have time to see a movie. When?\nMarsha: Are you busy this Thursday at 6pm?\nAnna: Let’s see …. I’m busy. I am going to tap dance with my friends Thursday night.\nMarsha: Tap dancing? That sounds fun!\nAnna: I’m still learning. But it is fun! Are you busy on Friday night?\nMarsha: Yes. Friday nights are when I visit my parents.\nAnna: What do you and your family do together?\nMarsha: We always eat dinner together and sometimes we play board games.\nAnna: Playing board games is fun, too! The word game Scrabble is my favorite.\nMarsha: I like Connect Four!\nAnna: I’m not busy Monday night. Are you?\nMarsha: I am busy on Monday night. I’m going to jog in the park with my friend. Do you jog?\nAnna: Oh! I always jog. Well, sometimes I jog. Okay, I never jog. But I will try because it is good for you.\nMarsha: I always feel great after I jog. How about on Wednesday night?\nAnna: Wednesday night I am not busy. Oh, no, wait. This Wednesday night I will be busy.\nMarsha: What are you doing?\nAnna: I’m going to teach children how to play the ukulele. Now, children, play ‘C.’ Good. I like your ‘C.’\nMarsha: The world does need more ukulele players.\nAnna: Marsha, it looks like we’ll never have time to see a movie. Wait a minute. Are you busy now?\nMarsha: It’s Saturday afternoon. This is always when I do my errands.\nAnna: Okay, but the new Star Wars movie is gonna start in 30 minutes.\nMarsha: I’ll do my errands on Sunday. Let’s go!\nAnna: Most days of the week, people are really busy. But it’s important to find time to be with your friends! Anna: Until next time!"));

const conversation = audio(stimulus("conversation", "B1", "", [
  ["main", "What problem does the question sent to VOA describe?", ["Forgetting the names of friends", "Finding an English course", "Keeping a conversation going when nervous", "Changing to a different job"], 2, "The letter explains why the speaker's conversations end quickly."],
  ["application", "How should a person respond to a friend's yes-or-no question?", ["Give some extra information and invite a reply.", "Change the topic immediately.", "Wait for the friend to answer first.", "Repeat the same question more slowly."], 0, "The speaker models adding a detail and asking the friend back."],
  ["attitude", "What is the presenter’s attitude to a learner’s unfamiliar pronunciation?", ["It makes new conversations impossible.", "It matters more than listening to people.", "It can prevent someone from asking questions.", "It need not prevent understanding if the person speaks clearly."], 3, "The final advice prioritises clarity over pronunciation differences."],
]), "continue-a-conversation-v1.mp3", voa("https://learningenglish.voanews.com/a/5240355.html",
  "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1",
  conversationTranscript, "VOA Learning English · Jill Robbins, Ashley Thompson"));

const science = audio(stimulus("science", "B2", "", [
  ["inference", "How does the outdoor area change what pupils do on a visit?", ["They watch the same recorded lessons outdoors.", "They take part in activities with living plants.", "They focus on copying displays more accurately.", "They learn mainly by looking at indoor exhibits."], 1, "The teacher describes planting seeds, watering them and watching them grow."],
  ["cause", "Which change has made the area less suitable for some turtles?", ["Seasonal water has become less common.", "There are more streams that dry in summer.", "Visitors now feed turtles in the woods.", "The museum is taking up a larger parking area."], 0, "Permanent water has replaced some of the seasonal habitat the turtles prefer."],
  ["purpose", "Why does the report include the example about ketchup?", ["To show how the museum raises money", "To explain why the museum keeps part of its campus closed", "To illustrate how a visit can connect familiar products to living plants", "To show that children generally dislike tomatoes"], 2, "The example illustrates gaps the living exhibit can help children connect."],
]), "living-science-exhibit-v1.mp3", voa("https://learningenglish.voanews.com/a/666856.html",
  "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1",
  scienceTranscript, "VOA Learning English · Mike O’Sullivan, Jerilyn Watson, Bob Doughty"));

const fixedMiddle = { id: "listening-fixed-middle", stimuli: [gym, friday, conversation, science] };
export const listeningForm: ObjectiveForm = {
  kind: "objective", skill: "LISTENING", publication: "PUBLISHED",
  version: "listening-pilot-1", ruleVersion: "listening-routing-1", keyVersion: "listening-key-1",
  stageOne: { id: "listening-routing", stimuli: [welcome, house] },
  routes: { LOW: { id: "listening-low", stimuli: [gym, friday] }, MID: fixedMiddle },
  fallback: fixedMiddle, confirmation: {},
  rules: {
    routeLowMax: 2, routeHighMin: 4, minimumRouteSources: 2, maxPlays: 2,
    decisionLevels: { "listening-low": ["A1", "A2"], "listening-fixed-middle": ["A1", "A2"] },
    levelCuts: {
      A1: { pass: 3, minimumSources: 2, near: 2 },
      A2: { pass: 3, minimumSources: 2, near: 2 },
    },
    fallbackRange: { levels: ["B1", "B2"], minHitsOnEachSource: 2 },
  },
};
