import {
  BabyIcon,
  BriefcaseIcon,
  BroomIcon,
  CakeIcon,
  CameraIcon,
  CarIcon,
  CodeIcon,
  ConfettiIcon,
  CookingPotIcon,
  CpuIcon,
  DeviceMobileIcon,
  DressIcon,
  FileTextIcon,
  FirstAidKitIcon,
  GiftIcon,
  GlobeIcon,
  GraduationCapIcon,
  HammerIcon,
  HandHeartIcon,
  HandshakeIcon,
  LaptopIcon,
  LightningIcon,
  MegaphoneIcon,
  MopedIcon,
  MusicNoteIcon,
  NeedleIcon,
  PackageIcon,
  PaintRollerIcon,
  PaletteIcon,
  PawPrintIcon,
  PencilLineIcon,
  PipeWrenchIcon,
  PlantIcon,
  PrinterIcon,
  RobotIcon,
  ScissorsIcon,
  ShieldCheckIcon,
  SoccerBallIcon,
  StorefrontIcon,
  ToolboxIcon,
  ToteIcon,
  TractorIcon,
  TrafficConeIcon,
  TranslateIcon,
  TruckIcon,
  VideoCameraIcon,
  WashingMachineIcon,
  type Icon,
} from "@phosphor-icons/react";

/**
 * The pictures and colours a kind of work can have. The app draws the same
 * list (lib/features/catalog/presentation/category_icon.dart): add to both.
 * An app that does not know a picture yet shows a briefcase. Stored as one
 * text: "camera", or "camera:blue" when another colour was chosen.
 */
export const CATEGORY_ICONS: ReadonlyArray<{
  key: string;
  icon: Icon;
  color: string;
  en: string;
  bn: string;
}> = [
  {
    key: "home",
    icon: ToolboxIcon,
    color: "green",
    en: "Home services",
    bn: "বাসার সেবা",
  },
  {
    key: "tools",
    icon: HammerIcon,
    color: "orange",
    en: "Tools",
    bn: "যন্ত্রপাতি",
  },
  { key: "care", icon: HandHeartIcon, color: "pink", en: "Care", bn: "যত্ন" },
  {
    key: "transport",
    icon: TruckIcon,
    color: "blue",
    en: "Transport",
    bn: "পরিবহন",
  },
  {
    key: "education",
    icon: GraduationCapIcon,
    color: "purple",
    en: "Education",
    bn: "শিক্ষা",
  },
  {
    key: "computer",
    icon: LaptopIcon,
    color: "teal",
    en: "Computer",
    bn: "কম্পিউটার",
  },
  {
    key: "event",
    icon: ConfettiIcon,
    color: "brown",
    en: "Events",
    bn: "অনুষ্ঠান",
  },
  {
    key: "work",
    icon: BriefcaseIcon,
    color: "grey",
    en: "General work",
    bn: "সাধারণ কাজ",
  },
  {
    key: "web",
    icon: GlobeIcon,
    color: "blue",
    en: "Website",
    bn: "ওয়েবসাইট",
  },
  { key: "code", icon: CodeIcon, color: "purple", en: "Coding", bn: "কোডিং" },
  {
    key: "app",
    icon: DeviceMobileIcon,
    color: "teal",
    en: "Mobile app",
    bn: "মোবাইল অ্যাপ",
  },
  {
    key: "chip",
    icon: CpuIcon,
    color: "teal",
    en: "IoT and circuits",
    bn: "IoT ও সার্কিট",
  },
  {
    key: "robot",
    icon: RobotIcon,
    color: "purple",
    en: "Robotics",
    bn: "রোবোটিক্স",
  },
  {
    key: "printer",
    icon: PrinterIcon,
    color: "grey",
    en: "Printing",
    bn: "প্রিন্ট",
  },
  {
    key: "camera",
    icon: CameraIcon,
    color: "pink",
    en: "Photo and content",
    bn: "ছবি ও কনটেন্ট",
  },
  {
    key: "video",
    icon: VideoCameraIcon,
    color: "red",
    en: "Video",
    bn: "ভিডিও",
  },
  {
    key: "marketing",
    icon: MegaphoneIcon,
    color: "orange",
    en: "Marketing",
    bn: "মার্কেটিং",
  },
  {
    key: "design",
    icon: PaletteIcon,
    color: "pink",
    en: "Design",
    bn: "ডিজাইন",
  },
  {
    key: "writing",
    icon: PencilLineIcon,
    color: "brown",
    en: "Writing",
    bn: "লেখালেখি",
  },
  {
    key: "translate",
    icon: TranslateIcon,
    color: "blue",
    en: "Translation",
    bn: "অনুবাদ",
  },
  {
    key: "music",
    icon: MusicNoteIcon,
    color: "purple",
    en: "Music",
    bn: "গান",
  },
  {
    key: "electric",
    icon: LightningIcon,
    color: "orange",
    en: "Electrical",
    bn: "বিদ্যুৎ",
  },
  {
    key: "plumbing",
    icon: PipeWrenchIcon,
    color: "blue",
    en: "Plumbing",
    bn: "প্লাম্বিং",
  },
  {
    key: "paint",
    icon: PaintRollerIcon,
    color: "orange",
    en: "Painting",
    bn: "রং",
  },
  {
    key: "construction",
    icon: TrafficConeIcon,
    color: "orange",
    en: "Construction",
    bn: "নির্মাণ",
  },
  {
    key: "cleaning",
    icon: BroomIcon,
    color: "green",
    en: "Cleaning",
    bn: "পরিষ্কার",
  },
  {
    key: "cooking",
    icon: CookingPotIcon,
    color: "red",
    en: "Cooking",
    bn: "রান্না",
  },
  {
    key: "laundry",
    icon: WashingMachineIcon,
    color: "blue",
    en: "Laundry",
    bn: "কাপড় ধোয়া",
  },
  { key: "garden", icon: PlantIcon, color: "green", en: "Garden", bn: "বাগান" },
  { key: "farm", icon: TractorIcon, color: "green", en: "Farming", bn: "কৃষি" },
  { key: "child", icon: BabyIcon, color: "pink", en: "Childcare", bn: "শিশু" },
  {
    key: "elderly",
    icon: HandshakeIcon,
    color: "brown",
    en: "Elderly care",
    bn: "বয়স্ক",
  },
  {
    key: "health",
    icon: FirstAidKitIcon,
    color: "red",
    en: "Health",
    bn: "স্বাস্থ্য",
  },
  {
    key: "beauty",
    icon: ScissorsIcon,
    color: "pink",
    en: "Beauty and tailoring",
    bn: "সাজ ও সেলাই",
  },
  {
    key: "delivery",
    icon: MopedIcon,
    color: "red",
    en: "Delivery",
    bn: "ডেলিভারি",
  },
  {
    key: "driving",
    icon: CarIcon,
    color: "blue",
    en: "Driving",
    bn: "গাড়ি চালানো",
  },
  {
    key: "moving",
    icon: PackageIcon,
    color: "brown",
    en: "Moving",
    bn: "মাল তোলা",
  },
  {
    key: "shop",
    icon: StorefrontIcon,
    color: "orange",
    en: "Shop",
    bn: "দোকান",
  },
  {
    key: "office",
    icon: FileTextIcon,
    color: "grey",
    en: "Office work",
    bn: "অফিসের কাজ",
  },
  {
    key: "sports",
    icon: SoccerBallIcon,
    color: "green",
    en: "Sports",
    bn: "খেলা",
  },
  {
    key: "security",
    icon: ShieldCheckIcon,
    color: "grey",
    en: "Security",
    bn: "পাহারা",
  },
  {
    key: "pets",
    icon: PawPrintIcon,
    color: "brown",
    en: "Pets",
    bn: "পোষা প্রাণী",
  },
  {
    key: "sewing",
    icon: NeedleIcon,
    color: "pink",
    en: "Sewing",
    bn: "সেলাই",
  },
  {
    key: "clothes",
    icon: DressIcon,
    color: "purple",
    en: "Clothes",
    bn: "পোশাক",
  },
  { key: "cake", icon: CakeIcon, color: "brown", en: "Cakes", bn: "কেক" },
  { key: "bag", icon: ToteIcon, color: "teal", en: "Bags", bn: "ব্যাগ" },
  {
    key: "gift",
    icon: GiftIcon,
    color: "blue",
    en: "Crafts and gifts",
    bn: "হাতের কাজ ও উপহার",
  },
];

export const CATEGORY_COLORS: Readonly<
  Record<string, { hex: string; en: string; bn: string }>
> = {
  green: { hex: "#0b7a50", en: "Green", bn: "সবুজ" },
  orange: { hex: "#b4500f", en: "Orange", bn: "কমলা" },
  pink: { hex: "#b92c62", en: "Pink", bn: "গোলাপি" },
  blue: { hex: "#2461bd", en: "Blue", bn: "নীল" },
  purple: { hex: "#7047ba", en: "Purple", bn: "বেগুনি" },
  teal: { hex: "#0c7482", en: "Teal", bn: "ফিরোজা" },
  brown: { hex: "#946010", en: "Brown", bn: "বাদামি" },
  red: { hex: "#b3352b", en: "Red", bn: "লাল" },
  grey: { hex: "#55665c", en: "Grey", bn: "ধূসর" },
};

/** What a stored text shows, in the app as well as here. */
export function categoryPicture(value: string | null | undefined) {
  const [key, color] = (value ?? "").split(":");
  const picture =
    CATEGORY_ICONS.find((item) => item.key === key) ??
    CATEGORY_ICONS.find((item) => item.key === "work")!;
  const chosen = color && CATEGORY_COLORS[color] ? color : picture.color;
  return { ...picture, color: chosen, hex: CATEGORY_COLORS[chosen]!.hex };
}

/** The shortest text for a choice: the picture's own colour is not written. */
export function categoryIconValue(key: string, color: string) {
  const own = CATEGORY_ICONS.find((item) => item.key === key)?.color;
  return own === color ? key : `${key}:${color}`;
}
