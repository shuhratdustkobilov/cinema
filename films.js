/*
  SHUHART — curated film data

  Add or edit titles in this file. Keep video fields empty until you have an
  authorized playback source.

  pCloud share page:
    videoType: "pcloud"
    videoUrl: "https://e.pcloud.link/publink/show?code=..."

  Direct video for MoviPlayer:
    videoType: "movi" // or "mp4", "hls", "mkv", "webm"
    videoUrl: "https://your-host.example/path/film.mp4"

  Optional subtitles:
    subtitleUrl: "https://your-host.example/subtitles/en.vtt"
    subtitleLabel: "English"
    subtitleLang: "en"

  Only add videos you own or are authorized to make available.
*/
window.SHUHART_FILMS = [
  {
    id: "dune-part-two", title: "Dune: Part Two", originalTitle: "Dune: Part Two", year: 2024,
    type: "Film", country: "United States / Canada", runtime: "2h 46m", rating: "8.5",
    genres: ["Sci-Fi", "Drama", "Adventure"], director: "Denis Villeneuve", cast: "Timothée Chalamet, Zendaya, Rebecca Ferguson",
    description: "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family. A vast, hypnotic story of power, belief and destiny.",
    note: "A monumental sci-fi epic about power, prophecy and the cost of belief.",
    poster: "https://images.unsplash.com/photo-1509316785289-025f5b846b35?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1509316785289-025f5b846b35?auto=format&fit=crop&w=2200&q=90",
    featured: true, videoType: "pcloud", videoUrl: "https://e.pcloud.link/publink/show?code=XZDxD07Zj8Rb3RMVALB5uOiMHNPyOL1Dor07", subtitleUrl: ""
  },
  {
    id: "perfect-days", title: "Perfect Days", originalTitle: "Perfect Days", year: 2023,
    type: "Film", country: "Japan / Germany", runtime: "2h 04m", rating: "7.9",
    genres: ["Drama", "Arthouse"], director: "Wim Wenders", cast: "Kōji Yakusho, Tokio Emoto, Arisa Nakano",
    description: "Hirayama finds quiet beauty in the rituals of his carefully structured life in Tokyo. Small encounters and fleeting moments slowly reveal the depth of an ordinary existence.",
    note: "A quietly radiant portrait of routine, attention and the beauty of ordinary days.",
    poster: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "in-the-mood-for-love", title: "In the Mood for Love", originalTitle: "花樣年華", year: 2000,
    type: "Film", country: "Hong Kong", runtime: "1h 38m", rating: "8.1",
    genres: ["Drama", "Romance", "Arthouse"], director: "Wong Kar-wai", cast: "Tony Leung, Maggie Cheung",
    description: "Two neighbours discover that their spouses are having an affair. Their restrained encounters become an intimate study of longing, memory and everything left unsaid.",
    note: "A visually exquisite meditation on longing, restraint and passing time.",
    poster: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "the-lighthouse", title: "The Lighthouse", originalTitle: "The Lighthouse", year: 2019,
    type: "Film", country: "United States / Canada", runtime: "1h 49m", rating: "7.4",
    genres: ["Drama", "Thriller", "Arthouse"], director: "Robert Eggers", cast: "Willem Dafoe, Robert Pattinson",
    description: "Two lighthouse keepers arrive on a remote island in the 1890s. As isolation tightens its grip, their uneasy partnership begins to fracture into obsession and madness.",
    note: "A claustrophobic descent into myth, isolation and the limits of reason.",
    poster: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "parasite", title: "Parasite", originalTitle: "기생충", year: 2019,
    type: "Film", country: "South Korea", runtime: "2h 12m", rating: "8.5",
    genres: ["Drama", "Thriller", "Comedy"], director: "Bong Joon-ho", cast: "Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong",
    description: "The members of a poor family gradually find their way into the household of a wealthy family. What begins as an elaborate scheme becomes a razor-sharp collision of class, desire and consequence.",
    note: "A brilliantly controlled collision of class, suspense and dark comedy.",
    poster: "https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "stalker", title: "Stalker", originalTitle: "Сталкер", year: 1979,
    type: "Film", country: "Soviet Union", runtime: "2h 43m", rating: "8.1",
    genres: ["Sci-Fi", "Drama", "Arthouse"], director: "Andrei Tarkovsky", cast: "Alexander Kaidanovsky, Anatoly Solonitsyn, Alisa Freindlich",
    description: "A guide leads a writer and a professor through a forbidden landscape known as the Zone, where a room is said to grant a person's deepest wish. The journey becomes a test of faith and desire.",
    note: "A philosophical journey through faith, desire and the unknown.",
    poster: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "aftersun", title: "Aftersun", originalTitle: "Aftersun", year: 2022,
    type: "Film", country: "United Kingdom / United States", runtime: "1h 42m", rating: "7.7",
    genres: ["Drama", "Arthouse"], director: "Charlotte Wells", cast: "Paul Mescal, Frankie Corio, Celia Rowlson-Hall",
    description: "Years later, Sophie revisits a holiday spent with her father. Fragments of memory, a camcorder and the distance between childhood and adulthood reveal what she could not understand at the time.",
    note: "A delicate, deeply felt film about memory, family and what remains unseen.",
    poster: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "grand-budapest", title: "The Grand Budapest Hotel", originalTitle: "The Grand Budapest Hotel", year: 2014,
    type: "Film", country: "United States / Germany", runtime: "1h 39m", rating: "8.1",
    genres: ["Comedy", "Drama"], director: "Wes Anderson", cast: "Ralph Fiennes, Tony Revolori, Saoirse Ronan",
    description: "A legendary concierge and his young protégé become entangled in a theft, a disputed inheritance and the changing fortunes of a grand European hotel.",
    note: "A meticulously composed caper, full of wit, melancholy and colour.",
    poster: "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "severance", title: "Severance", originalTitle: "Severance", year: 2022,
    type: "Series", country: "United States", runtime: "2 seasons", rating: "8.7",
    genres: ["Sci-Fi", "Drama", "Mystery"], director: "Ben Stiller, Aoife McArdle", cast: "Adam Scott, Britt Lower, Patricia Arquette",
    description: "Employees at Lumon Industries undergo a procedure that separates their work memories from their personal lives. The arrangement begins to unravel as questions about identity and freedom emerge.",
    note: "A precise, unsettling mystery about work, identity and the self.",
    poster: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  },
  {
    id: "twin-peaks", title: "Twin Peaks", originalTitle: "Twin Peaks", year: 1990,
    type: "Series", country: "United States", runtime: "3 seasons", rating: "8.7",
    genres: ["Drama", "Mystery", "Thriller"], director: "David Lynch, Mark Frost", cast: "Kyle MacLachlan, Michael Ontkean, Mädchen Amick",
    description: "An FBI agent arrives in a small logging town to investigate a young woman's murder. Beneath its familiar surface, the town reveals a strange and dreamlike world.",
    note: "A dreamlike cult series where small-town mystery meets the uncanny.",
    poster: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=850&q=88",
    backdrop: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=2200&q=90",
    videoType: "", videoUrl: "", subtitleUrl: ""
  }
];
