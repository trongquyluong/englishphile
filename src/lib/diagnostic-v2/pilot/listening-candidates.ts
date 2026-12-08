export type ListeningCandidate = {
  id: string;
  band: "B2/C1" | "C1/C2";
  title: string;
  credit: string;
  source: string;
  originalAudio: string;
  license: string;
  from: number;
  to: number;
  questions: Array<{
    target: "B2" | "C1" | "C2";
    construct: "argument" | "stance" | "implication" | "relationship";
    prompt: string;
    choices: [string, string, string, string];
    key: 0 | 1 | 2 | 3;
    from: number;
    to: number;
    rationale: string;
  }>;
};

export const nasaAudioPolicy = "https://www.nasa.gov/nasa-brand-center/images-and-media/";

// Editorial queue. These clips are never part of a scored learner form.
export const listeningCandidates: ListeningCandidate[] = [
  {
    id: "nasa-audience",
    band: "C1/C2",
    title: "Science in the 2020s · Writing for a different audience",
    credit: "NASA · Small Steps, Giant Leaps · Michelle Thaller and Deana Nunley",
    source: "https://www.nasa.gov/podcasts/small-steps-giant-leaps/small-steps-giant-leaps-episode-34-science-in-the-2020s/",
    originalAudio: "https://www.nasa.gov/wp-content/uploads/2023/07/episode-34-science-in-the-2020s.mp3",
    license: nasaAudioPolicy,
    from: 132.3,
    to: 239.9,
    questions: [
      {
        target: "C1", construct: "argument", from: 132.48, to: 152.96,
        prompt: "How does Thaller qualify the familiar trade-off between accessibility and accuracy?",
        choices: ["Accuracy is mainly a concern when scientists talk to their colleagues.",
          "Accessible explanations are possible if the speaker chooses what to explain and how with care.",
          "An audience must learn the original vocabulary before the speaker can be accurate.",
          "Accuracy is achievable only when the speaker avoids describing uncertainty."],
        key: 1, rationale: "She reports the objection, then says a deliberately framed explanation can stay accurate for listeners without the same background.",
      },
      {
        target: "C1", construct: "relationship", from: 168, to: 197.24,
        prompt: "How does the example of her training sessions develop the point made just before it?",
        choices: ["It shows why audiences should take responsibility for understanding technical results.",
          "It demonstrates that technical staff already agree about what a public explanation should achieve.",
          "It implies that making results exciting offsets gaps in audience comprehension.",
          "It turns the general principle into a test of whether speakers' choices serve the purpose they say they have."],
        key: 3, rationale: "She moves from starting with the audience to asking trainees their intention, then challenges whether their communication fulfils it.",
      },
      {
        target: "C2", construct: "stance", from: 197.24, to: 225.32,
        prompt: "What attitude does Thaller convey when she contrasts what scientists find fascinating with what a public audience understands?",
        choices: ["She appreciates why specialists value the fine detail while challenging the assumption that its significance transfers automatically.",
          "She treats specialists' interest in small details as a habit they should abandon even among peers.",
          "She treats public confusion as unavoidable whenever the findings are uncertain.",
          "She thinks scientists' enthusiasm is a substitute for explaining why the observations matter."],
        key: 0, rationale: "Her account grants the data, errors and small increments real value to insiders while explaining that a public audience may lack the context that makes those details meaningful.",
      },
      {
        target: "C2", construct: "implication", from: 225.32, to: 239.9,
        prompt: "Which revision best captures the stronger implication of what she calls code-switching?",
        choices: ["Retain the original evidence and sequence, replacing specialist terms one by one.",
          "Use the same strategy but give two definitions of every technical term.",
          "Reconsider what listeners need to take away and organise the explanation around that aim.",
          "Remove the observations and rely exclusively on a conclusion the audience can recall."],
        key: 2, rationale: "The closing correction expands the idea beyond vocabulary to strategy and communicative goals.",
      },
    ],
  },
  {
    id: "nasa-spacesuit",
    band: "B2/C1",
    title: "Spacesuits · Finding a workable pressure",
    credit: "NASA · Houston, We Have a Podcast · Les Padilla and Gary Jordan",
    source: "https://www.nasa.gov/podcasts/houston-we-have-a-podcast/spacesuits/",
    originalAudio: "https://www.nasa.gov/wp-content/uploads/2023/07/ep16_spacesuits.mp3",
    license: nasaAudioPolicy,
    from: 833.2,
    to: 971.6,
    questions: [
      {
        target: "B2", construct: "relationship", from: 833.4, to: 873.92,
        prompt: "What does the comparison with wearing several gloves help explain?",
        choices: ["Why the suit must fit tightly to retain body heat.",
          "Why the engineer prefers a glove test to a full suit test.",
          "Why making an ordinary movement in a pressurised suit takes extra effort.",
          "Why hand movements are easier than other movements in a suit."],
        key: 2, rationale: "The glove image illustrates resistance and fatigue. The explanation then extends the same idea to movements across the body.",
      },
      {
        target: "B2", construct: "relationship", from: 875.56, to: 911.44,
        prompt: "How does the discussion connect the pressure choice with the oxygen supply?",
        choices: ["A lower suit pressure eases movement and brings a need for a higher concentration of oxygen.",
          "A lower suit pressure increases fatigue and requires less oxygen.",
          "The pressure changes only after the type of oxygen supply is selected.",
          "The oxygen supply is used mainly because glove stiffness reduces circulation."],
        key: 0, rationale: "Padilla explains the mobility benefit of comparatively low pressure and then links that lower pressure to the use of pure oxygen.",
      },
      {
        target: "C1", construct: "argument", from: 875.56, to: 904.08,
        prompt: "What role does the account of people who have worked in both suits play?",
        choices: ["It supplies a measurement of which suit has the best oxygen system.",
          "It explains why the Russian suit was used as the standard for the tests.",
          "It shows that experienced crew can eliminate the effects of pressure.",
          "It supports the claim about relative ease of movement while allowing that the preferred setting still causes resistance."],
        key: 3, rationale: "The reported comparison bolsters the relative claim immediately after the speaker concedes that the selected pressure is still tiring.",
      },
      {
        target: "C1", construct: "stance", from: 935.8, to: 966.48,
        prompt: "What qualification does Padilla add to the host's suggestion that the current setting is the sweet spot?",
        choices: ["He attributes the setting to a preference that should apply to every suit.",
          "He limits the claim to this suit's certified configuration and implies a different design would need its own assessment.",
          "He admits that the pressure was selected without examining other settings.",
          "He shifts the meaning of the phrase to the maximum pressure the suit can withstand."],
        key: 1, rationale: "Padilla twice ties the choice to certification and explains that changing pressure also changes oxygen and suit capability requirements.",
      },
    ],
  },
];
