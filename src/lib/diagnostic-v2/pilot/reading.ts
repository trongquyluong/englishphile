import type { Level, Module, Question, Stimulus } from "../types";

type Item = [target: string, prompt: string, options: [string, string, string, string], key: number, rationale: string];
export function stimulus(id: string, level: Level, text: string, items: Item[]): Stimulus {
  const questions: Question[] = items.map(([target, prompt, options, key, rationale], index) =>
    ({ id: `${id}-${index + 1}`, target, prompt, options, key, rationale }));
  return { id, level, text, questions };
}
function module(id: string, ...stimuli: Stimulus[]): Module {
  return { id, stimuli };
}

export const readingRouting = module("reading-routing",
  stimulus("garden", "B1", "The school garden is open again after two weeks of repairs. The Thursday group will still meet at four, but this month it will meet beside the gym rather than at the garden gate. Bring gloves if you already have some. The school has enough for everyone else.", [
    ["detail", "Where should the Thursday group meet?", ["At the garden gate", "Beside the gym", "In the repair office", "In the main hall"], 1, "The new meeting place is beside the gym."],
    ["inference", "What can a learner without gloves do?", ["Join and borrow a pair", "Join after the month ends", "Help only with repairs", "Ask to change the meeting day"], 0, "The school has gloves for people who do not have any."],
  ]),
  stimulus("repair-cafe", "B2", "The repair café used to advertise how many broken objects its volunteers fixed each month. It now also records whether visitors try a second repair at home. A small fix carried out entirely by a volunteer can look good in the monthly totals, the organiser says, while doing little to make visitors more confident. A slow repair that a visitor completes with guidance may do the opposite.", [
    ["purpose", "Why does the café collect another measure?", ["To predict how many volunteers will leave", "To decide when the café should open", "To see whether visitors build skills they use later", "To compare prices with other cafés"], 2, "Home repairs indicate transfer of skills and confidence."],
    ["inference", "Which visit shows the contrast in the last sentence?", ["A volunteer repairs two objects alone.", "A visitor works slowly with advice and later tries another repair.", "A visitor leaves with an object a volunteer fixed quickly.", "A volunteer records a repair before it is finished."], 1, "Guided completion can take longer yet encourage independent repair."],
  ]),
);

export const readingRoutes = {
  LOW: module("reading-low",
    stimulus("pool", "A1", "POOL CLOSED TODAY. Swimming lessons start again on Friday. Pay at the front desk.", [
      ["detail", "When do lessons start again?", ["Today", "Thursday", "Friday", "Saturday"], 2, "The notice says Friday."],
      ["instruction", "Where do swimmers pay?", ["At the front desk", "In the pool", "Outside the school", "By the bus stop"], 0, "Payment is at the front desk."],
    ]),
    stimulus("message", "A1", "Hi May! I have your blue bag. I am at the station. Come at six. — Tom", [
      ["detail", "What colour is the bag?", ["Red", "Blue", "White", "Green"], 1, "Tom has the blue bag."],
      ["detail", "Where is Tom?", ["At home", "At school", "At the shop", "At the station"], 3, "Tom says he is at the station."],
    ]),
    stimulus("library", "A2", "The library is moving its Saturday story group upstairs because electricians will work in the usual room. Families with pushchairs can leave them by the lift. The lift will still be working.", [
      ["detail", "Why will the group meet upstairs?", ["The lift is closed.", "The group is too large.", "People are working in its usual room.", "The library is opening late."], 2, "Electricians will work in the usual room."],
      ["instruction", "What can families do with a pushchair?", ["Leave it by the lift", "Take it to the old story room", "Leave it in the street", "Ask the electrician to carry it"], 0, "The message gives a place to leave pushchairs."],
    ]),
    stimulus("market", "A2", "We can still visit the market on Sunday. The bus stop next to my house is closed, so let's meet at the stop outside the bakery instead. I'll bring lunch unless you'd rather buy something there.", [
      ["detail", "Where does the writer want to meet?", ["At the market entrance", "At the first bus stop", "At home", "At the stop by the bakery"], 3, "The bakery stop replaces the usual one."],
      ["inference", "When might the writer leave lunch at home?", ["If the bus is late", "If the friend wants to buy food at the market", "If the bakery is shut", "If they meet on Sunday"], 1, "The condition is the friend's preference to buy food there."],
    ]),
  ),
  MID: module("reading-mid",
    stimulus("bike", "B1", "Volunteers at the bike park used to spend most of each shift explaining the same safety rules. They put picture signs at the entrance, but some visitors walked straight past them. Now a volunteer gives each new visitor a map that includes the rules. This leaves the other volunteers free to help people on the paths.", [
      ["cause", "Why were picture signs insufficient?", ["Some newcomers did not stop to look at them.", "They listed only some of the rules.", "Visitors took them home.", "They were too close to the paths."], 0, "Some visitors went past the signs without reading."],
      ["main", "What is the main benefit of the new arrangement?", ["The park can use fewer maps.", "Returning visitors have to learn new rules.", "Volunteers can spend more time helping on the paths.", "The rules can change every week."], 2, "Individual handoff frees the other volunteers."],
    ]),
    stimulus("film", "B1", "At the film club, each group can choose its own subject. Last year several films were unfinished because students planned stories that needed too many locations. This year the club asks each team to use one location. The leader still wants different kinds of stories and will show examples of how one room can be made to look different.", [
      ["detail", "What caused several films to remain unfinished?", ["Teams missed the meeting.", "Teams chose stories that needed too many places.", "The club ran out of cameras.", "The leader changed the subjects."], 1, "Too many locations caused the delays."],
      ["inference", "What remains up to the teams?", ["Where the club meets", "How many locations to use", "What their film is about", "Which films last year were unfinished"], 2, "Teams still choose their own subject."],
    ]),
    stimulus("shade", "B2", "The council compares two plans for cooling the school yard. One puts sails above the busiest benches and lowers the temperature immediately. The other plants trees in less crowded parts of the yard. Trees take years to grow, but shade moves across the ground as the sun moves, and a planted area may eventually attract use. A count made today would favour the benches. It would also assume that tomorrow's pupils use the yard in the same way.", [
      ["inference", "Which assumption does the writer question?", ["Plants will need water at first.", "Temperature can be measured.", "Where pupils gather will stay the same.", "Sails can shade benches."], 2, "The final sentence challenges the continued use of current gathering patterns."],
      ["purpose", "Why mention the immediate effect of sails?", ["To concede a strength of one option before considering longer-term effects", "To show the council has already made its choice", "To prove trees have no role in the yard", "To explain why it is hard to measure temperature"], 0, "The direct benefit is contrasted with changes to use over time."],
    ]),
    stimulus("maps", "B2", "The museum invited visitors to annotate a map with places that felt important. Many wrote about the main square, which also featured in the examples at the top of the form. The team is keeping the entries, but it will move the examples to a separate sheet next time. The aim is to see whether the same places emerge with less guidance.", [
      ["attitude", "How does the team treat the current entries?", ["As proof that famous places matter most", "As useful but possibly influenced by the form", "As too incomplete to keep", "As equally representative of every place"], 1, "The example may direct attention; they keep the entries and alter collection."],
      ["inference", "What would a different result next time suggest?", ["The square had closed.", "The examples might have influenced which places people named.", "The museum should stop collecting maps.", "People wrote fewer entries because they had no sheet."], 1, "Changing the examples' placement is intended to test prompting effects."],
    ]),
  ),
  HIGH: module("reading-high",
    stimulus("quiet", "C1", "In a trial to create quiet study space, the school introduced a silent hour in the library. Complaints fell. It was tempting to treat that as evidence that the place had grown more usable. Yet the largest decrease came from pupils who had stopped coming at that hour. Nobody had invited them to the review meeting, whose participants were recruited from the library tables.\n\nThe hour may work well for the people it was designed to help. To decide whether it should replace other sessions, however, we would need to hear from pupils whose informal group study has shifted elsewhere.", [
      ["implicit", "What weakens the complaint count as a measure?", ["Complaints rose after the meeting.", "People affected by the change may simply have left the sample.", "Some participants worked silently before the trial.", "Pupils were required to complain anonymously."], 1, "Withdrawal changes which people are present to complain."],
      ["stance", "Which position does the author take?", ["Remove the silent hour immediately.", "Keep replacing group sessions until complaints rise.", "The silent hour could help, but the case for expanding it needs broader evidence.", "Group study should always have priority."], 2, "The second paragraph allows the benefit and qualifies expansion."],
    ]),
    stimulus("posters", "C1", "The city issues a prize for the most effective public information poster. This year the jury ranked clarity by how quickly readers chose the right action. The highest-ranked poster gave a direct instruction, but visitors who felt it did not apply to them ignored it before the timing began.\n\nThere is a case for retaining the timing exercise: once a reader is engaged, quick recognition matters. It would be more informative as the second stage of a test that also asks who stops to read in the first place.", [
      ["argument", "What distinction drives the author's proposal?", ["Who reads and who understands after deciding to read", "Readers who use the web and those who do not", "Creative design and the cost of printing", "Speed of printing and speed of ranking"], 0, "The proposed first stage measures initial engagement."],
      ["purpose", "Why does the writer defend the timing exercise?", ["To reject the jury's goal of clarity", "To show fast reading can be assessed without a poster", "To retain valid information about one step in a broader process", "To show the engagement test would take too long"], 2, "Timing remains relevant conditional on engagement."],
    ]),
    stimulus("access", "C2", "A gallery describes its new late opening as the end of 'access by appointment'. Formally, it is right: nobody now has to request a slot. But places on the only bus home are still reserved in advance. The distinction matters to a gallery that reports access in visitor-hours; it matters less to someone who still needs a booking, merely with a different institution.\n\nIt would be equally misleading to say nothing changed. The gallery has moved one gate it controls. The error lies in letting an administrative unit of action become the unit in which a visitor's freedom is imagined.", [
      ["nuance", "What does the final sentence criticise?", ["Reporting measurable changes in timetables", "Treating a change within one institution as if it described the whole visitor experience", "Using appointment systems for bus travel", "Claiming the gallery has taken any action at all"], 1, "It contrasts a gallery-controlled gate with the journey as a whole."],
      ["stance", "Why grant that the gallery is formally right?", ["To accept a narrowly stated claim before questioning the broader implication", "To withdraw the criticism of the transport policy", "To suggest the visitor's problem is purely legal", "To conclude no one has benefited"], 0, "The concession separates literal truth from practical implication."],
    ]),
    stimulus("archive", "C2", "At the archive, contributors can label a photograph 'unidentified'. A contractor proposed replacing the label with 'unknown', on the grounds that the two words lead to the same search results. A volunteer objected that 'unidentified' describes the state of an inquiry, whereas 'unknown' can sound as if there is nobody left with knowledge to offer.\n\nThe director kept both. A record could be unidentified to the archive and yet known to someone outside it. This was called a compromise, as if one side had yielded a little meaning to the other. In fact, keeping the distinction exposed whose knowledge had counted as knowledge in the first place.", [
      ["implication", "What does the author imply about calling the decision a compromise?", ["It gives the volunteers more power than the director.", "It understates a change in whose perspective the catalogue recognises.", "It is accurate because the terms have interchangeable meanings.", "It exaggerates a change in how many photos can be searched."], 1, "The decision exposes an assumption about the institution as the source of knowledge."],
      ["rhetoric", "What role does the contractor's argument play?", ["It demonstrates that searchable words can always be replaced.", "It establishes that the photographs are beyond recognition.", "It supplies a technically adequate account whose limits the text then exposes.", "It shows the archive had invited outside identifications before the dispute."], 2, "Equivalent search results leave the pragmatic effect of the label unexamined."],
    ]),
  ),
};

export const readingConfirmation = {
  A1: module("confirm-a1", stimulus("hall", "A1", "MUSIC ROOM. Open after lunch. No food inside.", [
    ["detail", "When is the room open?", ["Before school", "After lunch", "Only on Friday", "At breakfast"], 1, "The note says after lunch."],
    ["instruction", "What must you leave outside?", ["Music books", "Bags", "Shoes", "Food"], 3, "No food inside."],
  ])),
  A2: module("confirm-a2", stimulus("tickets", "A2", "The cinema will hold your tickets until ten minutes before the film. If you arrive later, the cinema may sell your seats. You can collect the tickets from the machine or ask at the desk.", [
    ["condition", "When might you lose your seats?", ["If you ask at the desk", "If you arrive less than ten minutes before the film", "If you use the machine", "If the film starts early"], 1, "Arriving past the hold cutoff may result in resale."],
    ["instruction", "What can you do if the machine is busy?", ["Wait until the film ends", "Book another seat", "Ask at the desk", "Pay the person behind you"], 2, "The desk is offered as an alternative."],
  ])),
  B1: module("confirm-b1", stimulus("bus-survey", "B1", "A youth centre changed its opening hours after a survey. Most students asked for a later closing time. However, students who took the last bus home said they could stay late only on Fridays, when that bus runs later. The centre is trying a late Friday first.", [
    ["cause", "Why is the centre starting with Fridays?", ["More buses run in the morning.", "The last bus is later that day.", "The survey was taken on Friday.", "The centre is usually closed on Friday."], 1, "Friday's later last bus allows more students to stay."],
    ["main", "What did most students want?", ["A later closing time", "An earlier bus on Fridays", "A different survey", "More places to study at home"], 0, "This is explicitly reported in the survey."],
  ])),
  B2: module("confirm-b2", stimulus("lights", "B2", "A school replaced broken corridor lamps with lights that switch on when someone walks by. The electricity bill fell, but the first report compared a winter month to a spring month. The maintenance lead has asked for a second report comparing the same month over two years before requesting more money.", [
    ["inference", "Why is the first comparison weak?", ["The maintenance lead did not see the bill.", "The different seasons could affect how much light was needed.", "The new lights do not switch on in spring.", "The same month has already been compared across years."], 1, "Season is a competing explanation for the change."],
    ["stance", "What best describes the lead's position?", ["Reject the new lights.", "Approve expansion because bills fell.", "Seek stronger evidence before funding expansion.", "Wait until all the lamps have broken."], 2, "The lead requests a better comparison before asking for funding."],
  ])),
  C1: module("confirm-c1", stimulus("loan", "C1", "The library's device loan scheme recorded longer loans in its second year. The manager saw this as demand for flexible study. The repair team pointed out that students might retain machines merely to avoid losing access while their own devices were repaired.\n\nThe accounts by themselves cannot select between the explanations. A short question at renewal could, at modest cost, reveal whether the scheme supports continued study or absorbs delays elsewhere.", [
    ["synthesis", "Why do the accounts fail to resolve the issue?", ["They record duration, which is compatible with each explanation.", "They do not record loans in the second year.", "They already include a question at renewal.", "They record repair costs for each loan."], 0, "Duration alone is consistent with either motive."],
    ["purpose", "What is the question at renewal meant to add?", ["A reason for continuing to borrow", "A shorter return deadline", "A count of libraries running repairs", "An estimate of the cost of lending"], 0, "Reasons separate mechanisms underlying duration."],
  ])),
  C2: module("confirm-c2", stimulus("benchmark", "C2", "A notice calls the new canteen queue 'fairer', because each order is now served in the sequence it arrives at the counter. Compare that with the old practice: a member of staff would sometimes finish assembling a simple order while a complicated one was still being made. Neither sequence can give everyone priority.\n\nWhat has changed is the meaning of a place in the queue. The old queue marked a claim to attention, the new one a claim to be finished with first. The notice presents the second meaning as if it had been there all along.", [
    ["rhetoric", "Which implicit move does the author challenge?", ["Treating a shift in what priority means as restoration of a self-evident rule", "Assuming the kitchen can make two meals at once", "Claiming the old order was always served first", "Confusing the counter with the place of payment"], 0, "The notice assumes one meaning of place without acknowledging the change."],
    ["nuance", "Why state that neither sequence gives everyone priority?", ["To dismiss the concept of queues altogether", "To show that declaring one ordering fairer depends on what priority is taken to mean", "To establish that staff cannot finish complicated orders", "To argue everyone should be served at the same time"], 1, "The text shifts the evaluation to the underlying claim being ordered."],
  ])),
};
