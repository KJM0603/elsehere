namespace LanguageTown
{
    public sealed class Word
    {
        public readonly string En, Ko;
        public Word(string en, string ko) { En = en; Ko = ko; }
    }

    // Names shown under the centre dot. Object names are matched by whole words, most specific first,
    // so curated Korean meanings appear instantly without a translation server.
    public static class Lexicon
    {
        private static readonly string[][] entries =
        {
            new[] { "wheel", "wheel", "바퀴" },
            new[] { "door handle", "door handle", "문손잡이" },
            new[] { "bench", "bench", "벤치" },
            new[] { "bus stop", "bus stop", "버스 정류장" },
            new[] { "bus", "bus", "버스" },
            new[] { "taxi stand", "taxi stand", "택시 승강장" },
            new[] { "taxi sign", "taxi sign", "택시 표시등" },
            new[] { "taxi", "taxi", "택시" },
            new[] { "mia", "barista", "바리스타" },
            new[] { "leo", "server", "종업원" },
            new[] { "sam", "check-in agent", "체크인 직원" },
            new[] { "joe", "taxi driver", "택시 기사" },
            new[] { "alex", "passerby", "행인" },
            new[] { "walker", "pedestrian", "보행자" },
            new[] { "coffee machine", "coffee machine", "커피 머신" },
            new[] { "cup", "cup", "컵" },
            new[] { "jar", "jar", "병" },
            new[] { "menu board", "menu board", "메뉴판" },
            new[] { "departure board", "departure board", "출발 안내판" },
            new[] { "check-in counter", "check-in counter", "체크인 카운터" },
            new[] { "counter", "counter", "카운터" },
            new[] { "armchair", "armchair", "안락의자" },
            new[] { "chair", "chair", "의자" },
            new[] { "seat", "seat", "좌석" },
            new[] { "sofa", "sofa", "소파" },
            new[] { "cushion", "cushion", "쿠션" },
            new[] { "desk", "desk", "책상" },
            new[] { "table", "table", "탁자" },
            new[] { "pillow", "pillow", "베개" },
            new[] { "blanket", "blanket", "이불" },
            new[] { "bed", "bed", "침대" },
            new[] { "bookshelf", "bookshelf", "책장" },
            new[] { "book", "book", "책" },
            new[] { "notebook", "notebook", "공책" },
            new[] { "rug", "rug", "러그" },
            new[] { "street lamp", "street lamp", "가로등" },
            new[] { "pendant", "pendant light", "펜던트 조명" },
            new[] { "lamp", "lamp", "스탠드" },
            new[] { "planter", "planter", "화분" },
            new[] { "plant", "plant", "식물" },
            new[] { "shrub", "shrub", "관목" },
            new[] { "tree", "tree", "나무" },
            new[] { "tv", "TV", "텔레비전" },
            new[] { "mirror", "mirror", "거울" },
            new[] { "picture", "picture", "그림" },
            new[] { "suitcase", "suitcase", "여행 가방" },
            new[] { "clock", "clock", "시계" },
            new[] { "curtain", "curtain", "커튼" },
            new[] { "window", "window", "창문" },
            new[] { "door", "door", "문" },
            new[] { "awning", "awning", "차양" },
            new[] { "fascia", "sign", "간판" },
            new[] { "sign", "sign", "표지판" },
            new[] { "roof", "roof", "지붕" },
            new[] { "ceiling", "ceiling", "천장" },
            new[] { "facade", "wall", "벽" },
            new[] { "wall", "wall", "벽" },
            new[] { "floor", "floor", "바닥" },
            new[] { "zebra", "crosswalk", "횡단보도" },
            new[] { "sidewalk", "sidewalk", "인도" },
            new[] { "curb", "curb", "연석" },
            new[] { "walkway", "sidewalk", "인도" },
            new[] { "asphalt", "road", "도로" },
            new[] { "junction", "road", "도로" },
            new[] { "lane", "road", "도로" },
            new[] { "grass", "grass", "잔디" },
        };

        public static Word Find(string objectName)
        {
            if (string.IsNullOrEmpty(objectName)) return null;
            string text = " " + objectName.ToLowerInvariant().Replace('-', ' ').Replace('·', ' ') + " ";
            foreach (var entry in entries)
                if (text.Contains(" " + entry[0].Replace('-', ' ') + " ")) return new Word(entry[1], entry[2]);
            return null;
        }
    }
}
