/**
 * SHUHART single source of truth for catalog metadata and playable media.
 * Add a title here and attach its pCloud Public Folder Direct Link in video_url.
 */
import type { MediaItem } from "../types/media.ts";

export const MEDIA_LIBRARY: MediaItem[] = [
  {
    id: 693134,
    title: "Dune: Part Two",
    type: "movie",
    media_type: "movie",
    overview:
      "Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a path of revenge against the conspirators who destroyed his family.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5200bm.jpg",
    vote_average: 8.2,
    vote_count: 5300,
    release_date: "2024-02-27",
    genres: ["Sci-Fi", "Adventure", "Action"],
    tagline: "Long live the fighters.",
    featured: true,
    video_url: "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/Dune_%20Part%20Two.mp4",
  },
  {
    id: 157336,
    title: "Interstellar",
    type: "movie",
    media_type: "movie",
    overview:
      "The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel and conquer the vast distances involved in an interstellar voyage.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/rAiYTsqJiOamC00jz9v7Zq6KqVb.jpg",
    vote_average: 8.4,
    vote_count: 36000,
    release_date: "2014-11-05",
    genres: ["Sci-Fi", "Drama", "Adventure"],
    tagline: "Mankind was born on Earth. It was never meant to die here.",
    featured: true,
  },
  
  {
    id: 1396,
    title: "Breaking Bad",
    type: "tv",
    media_type: "tv",
    overview:
      "Walter White, a New Mexico chemistry teacher, is diagnosed with Stage III cancer and given a prognosis of two years left to live. He chooses to enter the dangerous world of drugs and crime promising his family financial security.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/9faGSFi5jam6pDWGNd0p8J2vPtL.jpg",
    vote_average: 8.9,
    vote_count: 14200,
    release_date: "2008-01-20",
    genres: ["Drama", "Crime"],
    tagline: "Change the equation.",
    featured: true,
    seasons_count: 5,
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 7,
        episodes: [
          {
            episode_number: 1,
            name: "Pilot",
            runtime: 58,
            overview:
              "When an unassuming high school chemistry teacher discovers he has lung cancer, he partners with a former student to cook methamphetamine.",
          },
          {
            episode_number: 2,
            name: "Cat's in the Bag...",
            runtime: 48,
            overview:
              "Walt and Jesse attempt to dispose of two bodies while krazy-8 remains captive.",
          },
          {
            episode_number: 3,
            name: "...And the Bag's in the River",
            runtime: 48,
            overview:
              "Walt wrestles with a fateful decision while cleaning up the aftermath.",
          },
          {
            episode_number: 6,
            name: "Crazy Handful of Nothin'",
            runtime: 48,
            overview:
              "Walt adopts the alias Heisenberg and pays a visit to Tuco Salamanca.",
          },
        ],
      },
      {
        season_number: 2,
        name: "Season 2",
        episode_count: 13,
        episodes: [
          {
            episode_number: 1,
            name: "Seven Thirty-Seven",
            runtime: 47,
            overview: "Walt and Jesse realize just how violent Tuco can be.",
          },
        ],
      },
      {
        season_number: 5,
        name: "Season 5",
        episode_count: 16,
        episodes: [
          {
            episode_number: 14,
            name: "Ozymandias",
            runtime: 48,
            overview:
              "Everyone copes with the horrifying fallout in the desert.",
          },
          {
            episode_number: 16,
            name: "Felina",
            runtime: 55,
            overview: "Walt settles his final affairs.",
          },
        ],
      },
    ],
  },
  {
    id: 1399,
    title: "Game of Thrones",
    type: "tv",
    media_type: "tv",
    overview:
      "Seven noble families fight for control of the mythical land of Westeros. Friction between the houses leads to full-scale war, while an ancient enemy wakes once again in the far north.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg",
    vote_average: 8.4,
    vote_count: 23500,
    release_date: "2011-04-17",
    genres: ["Sci-Fi & Fantasy", "Drama", "Action & Adventure"],
    tagline: "Winter is coming.",
    featured: false,
    seasons_count: 8,
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 10,
        episodes: [
          {
            episode_number: 1,
            name: "Winter Is Coming",
            runtime: 62,
            overview:
              "Jon Arryn dies under mysterious circumstances; King Robert rides to Winterfell to summon Eddard Stark.",
          },
          {
            episode_number: 2,
            name: "The Kingsroad",
            runtime: 56,
            overview:
              "Bran survives the fall; Jon Snow heads North to join the Night's Watch.",
          },
          {
            episode_number: 9,
            name: "Baelor",
            runtime: 57,
            overview:
              "Robb goes to war against the Lannisters; Ned Stark makes a fateful decision.",
          },
        ],
      },
    ],
  },
  {
    id: 94605,
    title: "Arcane",
    type: "anime",
    media_type: "tv",
    overview:
      "Amid the stark discord of twin cities Piltover and Zaun, two sisters fight on rival sides of a war between magic technologies and incompatible convictions.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/uDgy6hyPd82kOHh6I95FLtLnj6p.jpg",
    vote_average: 8.8,
    vote_count: 4200,
    release_date: "2021-11-06",
    genres: ["Animation", "Sci-Fi & Fantasy", "Action & Adventure"],
    tagline: "Welcome to the playground.",
    featured: true,
    seasons_count: 2,
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 9,
        episodes: [
          {
            episode_number: 1,
            name: "Welcome to the Playground",
            runtime: 43,
            overview:
              "Orphaned sisters Vi and Powder lead an unauthorized burglary into an affluent Piltover lab.",
          },
          {
            episode_number: 2,
            name: "Some Mysteries Are Better Left Unsolved",
            runtime: 41,
            overview:
              "Idealistic scientist Jayce risks his career to research illegal arcane magic.",
          },
          {
            episode_number: 3,
            name: "The Base Violence Necessary for Change",
            runtime: 44,
            overview:
              "An epic confrontation in the undercity leaves the sisters separated.",
          },
        ],
      },
    ],
  },
  {
    id: 27205,
    title: "Inception",
    type: "movie",
    media_type: "movie",
    overview:
      "Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life as payment for a task considered to be impossible: \"inception\", the implantation of another person's idea into a target's subconscious.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
    vote_average: 8.4,
    vote_count: 37000,
    release_date: "2010-07-15",
    genres: ["Action", "Sci-Fi", "Adventure"],
    tagline: "Your mind is the scene of the crime.",
    featured: false,
  },
  {
    id: 550,
    title: "Fight Club",
    type: "movie",
    media_type: "movie",
    overview:
      'A ticking-time-bomb insomniac and a slippery soap salesman channel primal male aggression into a shocking new form of therapy. Their concept catches on, with underground "fight clubs" forming in every town, until an eccentric gets in the way and ignites an out-of-control spiral toward oblivion.',
    poster_path:
      "https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/hZkgoQYus5vegHoetLkCJzb17zJ.jpg",
    vote_average: 8.4,
    vote_count: 28000,
    release_date: "1999-10-15",
    genres: ["Drama", "Thriller"],
    tagline: "Mischief. Mayhem. Soap.",
    featured: false,
  },
  {
    id: 155,
    title: "The Dark Knight",
    type: "movie",
    media_type: "movie",
    overview:
      "Batman raises the stakes in his war on crime. With the help of Lt. Jim Gordon and District Attorney Harvey Dent, Batman sets out to dismantle the remaining criminal organizations that plague the streets. The partnership proves to be effective, but they soon find themselves prey to a reign of chaos unleashed by a rising criminal mastermind known to the terrified citizens of Gotham as the Joker.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg",
    vote_average: 8.5,
    vote_count: 32500,
    release_date: "2008-07-16",
    genres: ["Drama", "Action", "Crime", "Thriller"],
    tagline: "Why So Serious?",
    featured: false,
  },
  {
    id: 324857,
    title: "Spider-Man: Into the Spider-Verse",
    type: "movie",
    media_type: "movie",
    overview:
      "Struggling to find his place in the world while juggling school and family, Brooklyn teenager Miles Morales is bitten by a radioactive spider and develops superpowers. When the Kingpin opens a multiverse portal, alternate Spider-heroes cross over.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/iiZZdoQBEYBv6id8su7ImL0oCbD.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/7d6wo0jw5L4q9vh6t8w3bE761u.jpg",
    vote_average: 8.4,
    vote_count: 15400,
    release_date: "2018-12-06",
    genres: ["Animation", "Action", "Adventure", "Sci-Fi"],
    tagline: "More than one wears the mask.",
    featured: false,
  },
  {
    id: 129,
    title: "Spirited Away (Sen to Chihiro no Kamikakushi)",
    original_title: "千と千尋の神隠し",
    type: "anime",
    media_type: "movie",
    overview:
      "A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had to free her family.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/mSDsSDwaP3E7dEfUPWy4J0djt4O.jpg",
    vote_average: 8.5,
    vote_count: 16200,
    release_date: "2001-07-20",
    genres: ["Anime", "Animation", "Family", "Fantasy"],
    tagline: "The tunnel led to a mysterious world...",
    featured: false,
  },
 
  {
    id: 66732,
    title: "Stranger Things",
    type: "tv",
    media_type: "tv",
    overview:
      "When a young boy vanishes, a small town uncovers a mystery involving secret experiments, terrifying supernatural forces and one strange little girl.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/56v2KjBlU4XaOv9rVYEQypROD7P.jpg",
    vote_average: 8.6,
    vote_count: 17000,
    release_date: "2016-07-15",
    genres: ["Sci-Fi & Fantasy", "Drama", "Mystery"],
    tagline: "Every ending has a beginning.",
    featured: false,
    seasons_count: 4,
    seasons: [
      {
        season_number: 1,
        name: "Season 1",
        episode_count: 8,
        episodes: [
          {
            episode_number: 1,
            name: "Chapter One: The Vanishing of Will Byers",
            runtime: 49,
            overview:
              "A young boy vanishes into thin air on his way home from a friend's house.",
          },
          {
            episode_number: 2,
            name: "Chapter Two: The Weirdo on Maple Street",
            runtime: 56,
            overview:
              "Lucas, Mike and Dustin try to talk to the girl they found in the woods.",
          },
        ],
      },
    ],
  },
  {
    id: 37854,
    title: "One Piece",
    original_title: "ワンピース",
    type: "anime",
    media_type: "tv",
    overview:
      'Years ago, the fearsome Pirate King, Gol D. Roger was executed leaving behind a huge cache of riches and the famed "One Piece". Monkey D. Luffy sets out to sea to form the Straw Hat Pirates and become the new King of the Pirates!',
    poster_path:
      "https://image.tmdb.org/t/p/w500/dB4EDhre2dsC2kxYDavyKWqLQwi.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/2rmK7mnchw9Xr3XdiTFSxTTLXqv.jpg",
    vote_average: 8.7,
    vote_count: 4500,
    release_date: "1999-10-20",
    genres: ["Anime", "Action & Adventure", "Comedy", "Animation"],
    tagline: "Set sail for adventure!",
    featured: false,
    seasons_count: 21,
    seasons: [
      {
        season_number: 1,
        name: "East Blue Saga",
        episode_count: 61,
        episodes: [
          {
            episode_number: 1,
            name: "I'm Luffy! The Man Who Will Become the Pirate King!",
            runtime: 25,
            overview:
              "Luffy bursts out of a barrel aboard a cruise ship seized by Alvida.",
          },
          {
            episode_number: 2,
            name: "The Great Swordsman Appears! Pirate Hunter Roronoa Zoro",
            runtime: 25,
            overview:
              "Luffy and Coby arrive at Shells Town to meet the notorious Zoro.",
          },
        ],
      },
    ],
  },
];
