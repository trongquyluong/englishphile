import type { Band, ProductiveForm, ProductiveSkill, Rubric, Task } from "../types";

const writing: Rubric = {
  version: "writing-rubric-1",
  criteria: [
    { id: "task", label: "Đáp ứng yêu cầu", anchors: ["Truyền được thông tin rất cơ bản.", "Nêu đủ điểm quen thuộc bằng câu ngắn.", "Đáp ứng các ý chính có chi tiết và lý do.", "Phát triển các ý và lập luận thích hợp.", "Phát triển ý phức tạp, có cân nhắc và dẫn chứng.", "Xử lý đầy đủ sắc thái và mâu thuẫn, tổng hợp thuyết phục."] },
    { id: "organisation", label: "Tổ chức", anchors: ["Đặt thông tin theo trật tự đơn giản.", "Nối các ý đơn bằng từ nối quen thuộc.", "Trình bày theo chuỗi rõ và chia đoạn khi thích hợp.", "Tổ chức đoạn và chuyển ý để lập luận dễ theo dõi.", "Điều phối trọng tâm và liên kết trong cấu trúc phức tạp.", "Tổ chức linh hoạt để làm rõ quan hệ tinh tế giữa các ý."] },
    { id: "register", label: "Ngôn ngữ phù hợp", anchors: ["Dùng công thức giao tiếp cơ bản.", "Điều chỉnh lời chào và yêu cầu theo tình huống quen.", "Giữ giọng điệu phù hợp mục đích và người đọc.", "Điều chỉnh giọng văn nhất quán, kể cả khi đề xuất hoặc phản biện.", "Chuyển sắc thái linh hoạt giữa đối tượng và mục đích.", "Kiểm soát ngụ ý và mức độ trang trọng tinh tế."] },
    { id: "range", label: "Độ đa dạng ngôn ngữ", anchors: ["Dùng vốn từ và mẫu câu thiết yếu.", "Dùng nhiều mẫu đơn trong chủ đề quen.", "Diễn đạt chi tiết và diễn giải khi thiếu từ.", "Dùng cấu trúc đa dạng và từ ngữ khá chính xác.", "Lựa chọn rộng với cách diễn đạt linh hoạt, chính xác.", "Diễn đạt phân biệt sắc thái bằng vốn từ và cấu trúc linh hoạt."] },
    { id: "accuracy", label: "Độ chính xác", anchors: ["Các cụm quen thuộc truyền được nghĩa.", "Lỗi thường gặp nhưng thông tin chính dễ hiểu.", "Kiểm soát cấu trúc quen; lỗi ít gây hiểu sai.", "Kiểm soát tốt cả một số cấu trúc phức; lỗi ít đáng kể.", "Duy trì độ chính xác cao trong bài phức tạp.", "Duy trì kiểm soát tinh tế khi diễn đạt dày đặc và phức tạp."] },
  ],
};

const speaking: Rubric = {
  version: "speaking-rubric-1",
  criteria: [
    { id: "task", label: "Đáp ứng yêu cầu", anchors: ["Nêu được thông tin rất cơ bản.", "Nêu thông tin quen thuộc và phản hồi đơn giản.", "Trình bày ý chính, phản hồi đúng trọng tâm và nêu lý do.", "Phát triển quan điểm, phản hồi có lý do và ví dụ.", "Xử lý vấn đề phức tạp và phản hồi có cân nhắc.", "Tổng hợp và điều chỉnh sắc thái trong phản hồi khó."] },
    { id: "coherence", label: "Mạch lạc", anchors: ["Xếp các cụm thông tin đơn.", "Nối ý bằng các liên từ quen.", "Trình bày chuỗi ý có thứ tự và trọng tâm.", "Liên kết các phần của lập luận rõ ràng.", "Tổ chức và báo hiệu chuyển ý linh hoạt.", "Dẫn người nghe qua các quan hệ tinh tế một cách tự nhiên."] },
    { id: "fluency", label: "Trôi chảy", anchors: ["Ngắt nhiều, vẫn chuyển tải được vài cụm.", "Duy trì được lượt ngắn với khoảng dừng dễ thấy.", "Duy trì được đoạn nói dù cần thời gian tìm cách diễn đạt.", "Giữ nhịp tương đối đều, xử lý được một số chỗ vấp.", "Nói liền mạch và linh hoạt trong nhiệm vụ dài.", "Điều chỉnh nhịp và ngắt lời có chủ đích, diễn đạt lại tự nhiên."] },
    { id: "intelligibility", label: "Độ dễ hiểu", anchors: ["Một số từ quen hiểu được dù cần cố gắng.", "Người nghe hiểu được thông tin chính.", "Nhìn chung rõ, có lúc người nghe cần suy đoán.", "Trọng âm và ngữ điệu thường hỗ trợ nghĩa rõ.", "Phân đoạn, nhấn và ngữ điệu hỗ trợ lập luận và sắc thái.", "Điều khiển các dấu hiệu âm thanh để chuyển tải sắc thái tinh tế."] },
    { id: "language", label: "Sử dụng ngôn ngữ", anchors: ["Dùng từ và cụm cố định thiết yếu.", "Dùng câu đơn, lỗi thường xuyên nhưng truyền được ý.", "Diễn đạt chi tiết quen thuộc với kiểm soát hợp lý.", "Dùng vốn từ và cấu trúc tương đối rộng, kiểm soát tốt.", "Chọn cấu trúc và cách diễn đạt linh hoạt, chính xác.", "Phân biệt sắc thái với vốn diễn đạt rộng và kiểm soát cao."] },
  ],
};

const prompts: Record<ProductiveSkill, Record<Band, [Task, Task]>> = {
  WRITING: {
    LOW: [
      { id: "message", title: "A message to a friend", prompt: "You have your friend's notebook. Write a short message. Say what you have, where you can meet, and at what time. About 25–50 words." },
      { id: "account", title: "A short account", prompt: "Write for your club's noticeboard about a day when your plans changed. Say what you planned, what changed and what you did next. About 50–90 words." },
    ],
    MID: [
      { id: "email", title: "An email to the organiser", prompt: "A free afternoon club now overlaps with the last bus. Email the organiser. Explain the problem, suggest a workable change, and ask how they will consult students. About 90–140 words." },
      { id: "article", title: "An article for the school magazine", prompt: "Should a school lend equipment for student projects? Present a benefit, respond to a concern about cost or damage, and support a recommendation with an example. About 150–230 words." },
    ],
    HIGH: [
      { id: "memo", title: "A briefing for the student council", prompt: "After later library hours were introduced, visits increased but complaints about crowding also rose. Write a briefing for the student council. Explain what the evidence can and cannot show, distinguish two plausible interpretations and propose what to measure next. About 150–220 words." },
      { id: "editorial", title: "An editorial on student consultation", prompt: "One proposal gives each pupil one vote on school projects. A second gives groups most affected by a decision extra time to make their case. Write an editorial for students and families. Test the assumptions behind both ideas, address a strong objection and defend a qualified recommendation. About 220–320 words." },
    ],
  },
  SPEAKING: {
    LOW: [
      { id: "talk", title: "Talk about a familiar place", prompt: "Describe a place where you like to spend time. Say where it is, what you do there, and why you like it. Aim for 30–60 seconds." },
      { id: "reply", title: "Leave a reply", prompt: "Your friend says: ‘I can't meet at four. Can we meet later, and where should I go?’ Reply aloud. Offer a time and a place and give a simple reason. Aim for 20–45 seconds." },
    ],
    MID: [
      { id: "talk", title: "Recommend a club activity", prompt: "Your group can organise a repair workshop or a film afternoon. Recommend one option, explain two reasons and mention one difficulty. Aim for 60–100 seconds." },
      { id: "reply", title: "Respond to a concern", prompt: "A club member says: ‘Your plan sounds good, but new members might feel left out.’ Acknowledge the concern, propose a concrete change and explain how it would help. Aim for 45–90 seconds." },
    ],
    HIGH: [
      { id: "talk", title: "Brief the planning committee", prompt: "Propose a fair way to share the school's quiet spaces between independent learners and project teams. Compare the trade-offs, qualify your position and propose a way to evaluate it. Aim for 90–120 seconds." },
      { id: "reply", title: "Address two competing objections", prompt: "One representative says: ‘Your plan rewards those who reserve first.’ Another replies: ‘Without reservations, some learners won't come at all.’ Explain what each is assuming, revise one aspect of your plan and justify a safeguard. Aim for 60–120 seconds." },
    ],
  },
};

export function productiveForm(skill: ProductiveSkill, band: Band): ProductiveForm {
  return {
    kind: "productive", skill, band, publication: "PUBLISHED",
    version: `${skill.toLowerCase()}-${band.toLowerCase()}-pilot-1`,
    ruleVersion: "productive-decision-1",
    tasks: prompts[skill][band], rubric: skill === "WRITING" ? writing : speaking,
  };
}
