import type { PracticeDifficulty } from "@/lib/gym/catalog";
import type { WritingPrompt, WritingSource } from "@/lib/writing-prompts";

type Format = "paragraph" | "essay" | "letter" | "summary";
type HsgWritingPrompt = WritingPrompt & {
  level: "THCS" | "THPT";
  practiceNumber: number;
  sourceTitle: string;
  writingFormat: Format;
  formatLabel: string;
  practiceDifficulty: PracticeDifficulty;
  targetWordCount: string;
  rubric: string;
};

const formatLabels: Record<Format, string> = {
  paragraph: "Viết đoạn văn",
  essay: "Viết bài luận",
  letter: "Viết thư hoặc email",
  summary: "Tóm tắt",
};

function task(
  level: HsgWritingPrompt["level"], practiceNumber: number, practiceDifficulty: PracticeDifficulty, writingFormat: Format, slug: string, title: string,
  targetWordCount: string, statement: string, rubric: string,
  details: { source?: WritingSource; audience?: string; essayType?: WritingPrompt["essayType"] } = {},
): HsgWritingPrompt {
  return {
    level, practiceNumber, practiceDifficulty, writingFormat, slug: "hsg-writing-" + level.toLowerCase() + "-" + slug + "-v1",
    title: `[${level}] WRITING ${practiceNumber}`, sourceTitle: title, targetWordCount, statement, rubric,
    formatLabel: formatLabels[writingFormat], difficulty: "HSG", essayType: "Other", ...details,
  };
}

export const hsgWritingPrompts: readonly HsgWritingPrompt[] = [
  task("THCS", 1, "easy", "paragraph", "repair-workshop", "Buổi học sửa đồ ở trường", "120–150 từ",
    "Your school is considering a weekly repair workshop where students can learn to fix simple household items. Write one paragraph explaining whether this would be useful. Give two reasons and illustrate one with a specific example.",
    "Nội dung /9: nêu lập trường, hai lý do khác nhau và một ví dụ cụ thể về đồ vật có thể sửa. Bố cục /9: một đoạn với câu chủ đề rõ và các câu phát triển cùng luận điểm. Ngôn ngữ /9: từ vựng đúng ngữ cảnh, câu dễ hiểu. Chính tả và trình bày /3: dấu câu, viết hoa và 120–150 từ."),
  task("THCS", 2, "medium", "paragraph", "market-sounds", "Âm thanh ở chợ sáng", "120–150 từ",
    "Choose one sound that visitors might notice at an early morning market. In one paragraph, explain what it reveals about the people who work there. Include two details a visitor could observe and connect both to your main idea.",
    "Nội dung /9: chọn một âm thanh, hai quan sát cụ thể và giải thích chúng cho biết gì về người làm việc ở chợ. Bố cục /9: một đoạn xoay quanh cùng nhận xét. Ngôn ngữ /9: mô tả chính xác và liên kết rõ. Chính tả và trình bày /3: dấu câu, viết hoa và 120–150 từ."),
  task("THCS", 3, "hard", "essay", "school-prizes", "Giải thưởng cho sự tiến bộ", "200–230 từ",
    "Some schools award prizes only for the highest marks. Others also reward students who make the greatest improvement. Which approach is fairer? Give reasons and one school-based example.",
    "Nội dung /9: đối chiếu thành tích với mức tiến bộ, bảo vệ lựa chọn bằng lý do và ví dụ ở trường. Bố cục /9: mở bài có lập trường, thân bài phát triển lý do, kết bài chốt tiêu chí công bằng. Ngôn ngữ /9: lập luận rõ, dùng từ đúng và có liên kết. Chính tả và trình bày /3: dấu câu và 200–230 từ.",
    { essayType: "Opinion essay" }),
  task("THCS", 4, "hard", "essay", "outdoor-class", "Một tiết học ngoài trời", "180–220 từ",
    "A school can turn an unused courtyard into either a sheltered outdoor classroom or a small sports area. Discuss one benefit of each plan and recommend one. Explain how students who do not immediately benefit could still use the space.",
    "Nội dung /9: lợi ích cụ thể của mỗi phương án, khuyến nghị và cách phục vụ nhóm ít hưởng lợi. Bố cục /9: hai phương án trình bày cân đối và kết luận dựa trên lập luận. Ngôn ngữ /9: so sánh rõ và diễn đạt chính xác. Chính tả và trình bày /3: dấu câu và 180–220 từ.",
    { essayType: "Discussion essay" }),
  task("THCS", 5, "easy", "letter", "project-day", "Mời bạn cùng làm dự án", "80–100 từ",
    "A friend will visit your school for a project day. Write an email suggesting a project you could do together, explaining why it would suit both of you, and asking your friend to bring one useful item. Sign as Minh.",
    "Nội dung /9: nêu dự án, lý do phù hợp với hai bạn và vật dụng có công dụng cụ thể. Bố cục /9: lời chào, lời đề nghị rõ, kết thư và ký tên Minh. Ngôn ngữ /9: giọng thân mật phù hợp. Chính tả và trình bày /3: định dạng email và 80–100 từ.",
    { audience: "Người nhận là bạn. Dùng giọng thân mật." }),
  task("THCS", 6, "medium", "letter", "museum-visit", "Hỏi về buổi tham quan bảo tàng", "90–110 từ",
    "Your history club wants to visit a small museum on a Saturday. Write to the visitor desk. Give the size and age range of your group, ask whether a guide is available in the morning, and check where you can leave bags. Sign as Linh.",
    "Nội dung /9: đủ quy mô và độ tuổi, câu hỏi về hướng dẫn viên buổi sáng và nơi gửi túi. Bố cục /9: mục đích xuất hiện sớm, câu hỏi nhóm hợp lý và ký đúng tên. Ngôn ngữ /9: giọng lịch sự, câu hỏi dễ trả lời. Chính tả và trình bày /3: định dạng thư và 90–110 từ.",
    { audience: "Người nhận là bộ phận tiếp khách của bảo tàng. Dùng giọng lịch sự." }),
  task("THCS", 7, "medium", "summary", "umbrella-share", "Điểm mượn ô ở chợ", "90–110 từ",
    "Summarise the passage in your own words. Cover why the umbrella scheme began, what went wrong, and what the organisers changed. Leave out your own opinion.",
    "Nội dung /9: mưa bất chợt, giá ô thường trống, điểm trả bất tiện hoặc không tập trung, thêm điểm trả và phân lại ô. Bố cục /9: trình bày lý do, vướng mắc và điều chỉnh theo mạch rõ. Ngôn ngữ /9: diễn đạt bằng lời của mình và giữ đúng thông tin. Chính tả và trình bày /3: dấu câu và 90–110 từ.",
    { source: { kind: "text", title: "Borrowing an umbrella", text: [
      "Riverside Market sits between a bus stop and several narrow streets. During heavy showers, some shoppers waited under the roof long after making their purchases. Others rushed to the bus stop and arrived soaked. The market association put twenty donated umbrellas on a rack by the main entrance so visitors caught in the rain could borrow one.",
      "Borrowers were asked to return each umbrella on their next visit. After a storm, the rack often stayed empty for days. Stallholders said that some umbrellas were coming back through quieter entrances or being handed to the nearest shop. Some shoppers put off returning theirs because they rarely passed the main entrance.",
      "The association added marked return points at both side entrances and put simple instructions on the handles. Staff collected returns each afternoon and took spare umbrellas to the busiest entrance. Returns improved over the next few weeks, and volunteers kept counting stock to see whether the improvement lasted.",
    ].join("\n\n") } }),
  task("THCS", 8, "medium", "summary", "school-bus-stop", "Thử đổi chỗ đón xe", "90–120 từ",
    "Summarise why the school moved its afternoon bus stop, what happened in the trial and what arrangement it chose. Use your own words.",
    "Nội dung /9: cổng đông và khó quan sát, điểm mới bớt xung đột nhưng xa hơn, giữ điểm mới và điều chỉnh giờ/mở lối tắt. Bố cục /9: trình bày từ vấn đề đến bằng chứng và quyết định. Ngôn ngữ /9: chọn lọc và diễn đạt lại, không thêm suy đoán. Chính tả và trình bày /3: dấu câu và 90–120 từ.",
    { source: { kind: "text", title: "A bus stop one street away", text: [
      "For years, two buses picked up pupils directly outside Redwood School. At half past three, families on foot had to pass between waiting passengers and parked cars. A road-safety visit found that drivers turning out of the school could not easily see smaller children at the crossing.",
      "The school tested a stop one street away for three weeks. Staff logged fewer occasions when pedestrians and cars met at the gate. The extra walk, however, meant that children in clubs arriving just as they finished sometimes missed the first bus. One parent also pointed out that the new route had no shelter in heavy rain.",
      "The school decided to keep the new stop and shift the first departure five minutes later. It opened a side gate that shortened the walk without returning pupils to the crowded main crossing. Staff agreed to check the route again during the wettest month before asking for a permanent shelter.",
    ].join("\n\n") } }),
  task("THPT", 1, "medium", "paragraph", "council-explanations", "Công khai quyết định của hội học sinh", "150–180 từ",
    "A school is deciding whether its student council should publish short explanations of decisions that affect all pupils. In one paragraph, argue for a clear policy. State what should be published and address one legitimate concern about disclosure.",
    "Nội dung /9: chính sách rõ, phạm vi công khai và một lo ngại được xử lý khả thi. Bố cục /9: một đoạn có luận điểm nhất quán, dẫn giải và câu kết. Ngôn ngữ /9: lập luận chính xác và sắc thái phù hợp. Chính tả và trình bày /3: dấu câu và 150–180 từ."),
  task("THPT", 2, "easy", "paragraph", "sports-commentary", "Lời bình cho giải thể thao học đường", "150–180 từ",
    "A school radio team wants commentary for an inter-school sports event to work for listeners who cannot see the pitch. Write one paragraph arguing for the most useful change to its current commentary. Give a specific example and explain how it would help.",
    "Nội dung /9: đề xuất một thay đổi, minh họa bằng lời bình cụ thể, giải thích tác dụng với người nghe không nhìn thấy sân. Bố cục /9: một đoạn phát triển một đề xuất. Ngôn ngữ /9: diễn đạt mạch lạc, thuật ngữ vừa đủ. Chính tả và trình bày /3: dấu câu và 150–180 từ."),
  task("THPT", 3, "hard", "essay", "transport-priorities", "Ưu tiên đầu tư giao thông đô thị", "Tối thiểu 300 từ",
    "A city with limited funding can either improve bus services in outer neighbourhoods or build new cycling routes in the centre. Discuss the advantages of both proposals and argue which should receive funding first. Consider who benefits and who might be left out.",
    "Nội dung /9: phân tích cả hai phương án, nhóm hưởng lợi và nhóm có thể bị bỏ sót, lập tiêu chí ưu tiên có ví dụ. Bố cục /9: mạch so sánh và kết luận nhất quán. Ngôn ngữ /9: kiểm soát ngữ pháp, từ vựng thảo luận chính sách. Chính tả và trình bày /3: dấu câu và tối thiểu 300 từ.",
    { essayType: "Discussion essay" }),
  task("THPT", 4, "hard", "essay", "community-festivals", "Tiếng nói của cư dân trong lễ hội", "250–320 từ",
    "A town funds several small festivals. One proposal would give residents an annual vote on which events receive funding. Another would ask a panel to protect less popular traditions with small audiences. Evaluate both proposals and defend a fair way to allocate the budget.",
    "Nội dung /9: đánh giá cả biểu quyết và hội đồng, nhận diện nguy cơ của từng cách và bảo vệ một phương án phân bổ. Bố cục /9: tiêu chí nhất quán để dẫn tới kết luận. Ngôn ngữ /9: diễn đạt chính xác các đánh đổi. Chính tả và trình bày /3: dấu câu và 250–320 từ.",
    { essayType: "Discussion essay" }),
  task("THPT", 5, "medium", "letter", "debate-venue", "Đề xuất địa điểm thi tranh biện dễ tiếp cận", "150–180 từ",
    "Your school plans to host a debate tournament and has been offered a venue that some participants cannot easily reach. Write to the organiser. Explain the access problem, propose two practical adjustments and recommend which should be adopted first.",
    "Nội dung /9: nêu hạn chế cụ thể, hai biện pháp thực tế và lý do ưu tiên một biện pháp. Bố cục /9: mục đích, đề xuất, khuyến nghị, lời kết. Ngôn ngữ /9: giọng trang trọng và rõ ràng. Chính tả và trình bày /3: định dạng email và 150–180 từ.",
    { audience: "Người nhận là ban tổ chức giải tranh biện. Dùng giọng trang trọng." }),
  task("THPT", 6, "easy", "letter", "oral-history-permission", "Xin phép sử dụng bản ghi phỏng vấn", "120–160 từ",
    "Your youth history group interviewed a former railway worker. The local gallery now wants to play two short excerpts in an exhibition. Write to the interviewee, explaining the intended use, how visitors would hear the recording, and how the interviewee can review or decline the excerpts before opening day.",
    "Nội dung /9: nói rõ hai trích đoạn dùng vào việc gì, khách nghe ở đâu hoặc bằng cách nào, cùng cách duyệt hoặc từ chối trước khai mạc. Bố cục /9: lời đề nghị và hành động tiếp theo dễ tìm. Ngôn ngữ /9: lịch sự, tôn trọng quyền quyết định. Chính tả và trình bày /3: định dạng thư và 120–160 từ.",
    { audience: "Người nhận là người đã đồng ý phỏng vấn. Dùng giọng lịch sự và rõ ràng." }),
  task("THPT", 7, "medium", "summary", "heritage-seeds", "Hạt giống từ vườn cộng đồng", "120–150 từ",
    "Summarise the purpose of the seed exchange, the weaknesses revealed by its first year, and the response adopted by its members. Write in your own words and use only information from the passage.",
    "Nội dung /9: mục đích duy trì giống thích nghi tại chỗ, vấn đề nhãn và mùa vụ, hệ thống ghi chép và gói dự trữ, giới hạn dữ liệu sau thay đổi. Bố cục /9: gộp ý theo mục đích và diễn biến. Ngôn ngữ /9: chính xác, chọn lọc, diễn đạt lại. Chính tả và trình bày /3: dấu câu và 120–150 từ.",
    { source: { kind: "text", title: "The seed exchange that learned to keep records", text: [
      "On the coastal plain, gardeners had long saved seeds from beans and tomatoes that survived windy summers. When an old allotment closed, several volunteers worried that those seeds would disappear as the plots were cleared. They started a free exchange in a community greenhouse, inviting growers to leave a packet and take another. Their aim was to retain a range of varieties people could grow locally, including ones rarely offered by shops.",
      "By autumn the shelves looked full, but the packets told an incomplete story. Some gave only a vegetable name and others used different names for seed from the same stock. New gardeners struggled to tell which beans ripened before the first cold spell. A dry spring also meant that one popular variety had nearly disappeared from the exchange within a single growing season.",
      "The volunteers introduced a short record for each packet with its origin, planting date and harvest notes. They asked two growers in different locations to keep a reserve of the rarest varieties, so a single poor crop would be less likely to exhaust a supply. They kept participation free and offered help writing labels. The next year they received fewer unidentified packets, although they did not yet have enough seasons of records to say which varieties were most reliable.",
    ].join("\n\n") } }),
  task("THPT", 8, "hard", "summary", "food-waste-collection", "Thu gom rác thực phẩm theo quận", "150–200 từ",
    "The table shows households enrolled in food-waste collection in three districts in 2023 and 2025. Summarise the main features and make comparisons where relevant.",
    "Nội dung /9: tổng tăng từ 71 lên 81 nghìn, Central vẫn cao nhất dù giảm 4 nghìn, Riverside tăng tuyệt đối nhiều nhất với 9 nghìn, Hillview tăng 5 nghìn nhưng vẫn thấp nhất. Chỉ dùng số liệu trong bảng. Bố cục /9: có tổng quan và nhóm so sánh hợp lý. Ngôn ngữ /9: diễn đạt chính xác đơn vị, xu hướng, mức thay đổi. Chính tả và trình bày /3: dấu câu và 150–200 từ.",
    { source: { kind: "data", title: "Households enrolled in food-waste collection", unit: "Unit: thousands of households", columns: ["District", "2023", "2025"], rows: [["Central", "42", "38"], ["Riverside", "18", "27"], ["Hillview", "11", "16"]] } }),
];
