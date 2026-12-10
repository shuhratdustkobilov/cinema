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

  // Films added from the supplied catalogue screenshot.
  {
  "id": 424,
  "title": "Schindler's List",
  "type": "movie",
  "media_type": "movie",
  "overview": "The true story of Oskar Schindler, who saved more than a thousand Jewish refugees during the Holocaust by employing them in his factories.",
  "poster_path": "https://image.tmdb.org/t/p/w500/sF1U4EUQS8YHUYjNl3pMGNIQyr0.jpg",
  "backdrop_path": "",
  "vote_average": 8.6,
  "release_date": "1993-12-15",
  "genres": [
    "Drama",
    "History",
    "War"
  ],
  "tagline": "Whoever saves one life, saves the world entire.",
  "featured": false
},
  {
  "id": 105,
  "title": "Back to the Future",
  "type": "movie",
  "media_type": "movie",
  "overview": "Marty McFly is accidentally sent thirty years into the past in a time-traveling DeLorean and must make sure his future parents meet.",
  "poster_path": "https://image.tmdb.org/t/p/w500/7lyBcpYB0Qt8gYhXYaEZUNlNQAv.jpg",
  "backdrop_path": "",
  "vote_average": 8.3,
  "release_date": "1985-07-03",
  "genres": [
    "Adventure",
    "Comedy",
    "Science Fiction"
  ],
  "tagline": "He's the only kid ever to get into trouble before he was born.",
  "featured": false
},
  {
  "id": 510,
  "title": "One Flew Over the Cuckoo's Nest",
  "type": "movie",
  "media_type": "movie",
  "overview": "A rebellious prisoner feigns mental illness to avoid prison labor and finds himself challenging the rigid rules of a psychiatric institution.",
  "poster_path": "https://image.tmdb.org/t/p/w500/bYZumDpc1o0adyuAZjXqgkZ182m.jpg",
  "backdrop_path": "",
  "vote_average": 8.4,
  "release_date": "1975-11-19",
  "genres": [
    "Drama"
  ],
  "tagline": "If he's crazy, what does that make you?",
  "featured": false
},
  {
  "id": 92771,
  "title": "Papa",
  "original_title": "Папа",
  "type": "movie",
  "media_type": "movie",
  "overview": "A Russian drama about a father and son whose relationship is tested by ambition, separation and the difficult choices of family life.",
  "poster_path": "https://m.media-amazon.com/images/M/MV5BZmRkMWRjODgtMDZiYi00MmNiLTgzNmYtMTAyZTg5M2ZlNzMxXkEyXkFqcGc%40._V1_FMjpg_UX1000_.jpg",
  "backdrop_path": "",
  "vote_average": 7,
  "release_date": "2004-04-09",
  "genres": [
    "Drama"
  ],
  "featured": false
},
  {
  "id": 11,
  "title": "Star Wars: A New Hope",
  "original_title": "Звёздные войны. Эпизод IV — Новая надежда",
  "type": "movie",
  "media_type": "movie",
  "overview": "Luke Skywalker joins a group of rebels to rescue Princess Leia and help destroy the Empire's devastating battle station.",
  "poster_path": "https://image.tmdb.org/t/p/w500/6FfCtAuVAW8XJjZ7eWeLibRLWTw.jpg",
  "backdrop_path": "",
  "vote_average": 8.2,
  "release_date": "1977-05-25",
  "genres": [
    "Adventure",
    "Action",
    "Science Fiction"
  ],
  "tagline": "A long time ago in a galaxy far, far away...",
  "featured": false
},
  {
  "id": 85,
  "title": "Raiders of the Lost Ark",
  "original_title": "Indiana Jones and the Raiders of the Lost Ark",
  "type": "movie",
  "media_type": "movie",
  "overview": "Archaeologist Indiana Jones races against a Nazi expedition to find the biblical Ark of the Covenant.",
  "poster_path": "https://image.tmdb.org/t/p/w500/ceG9VzoRAVGwivFU403Wc3AHRys.jpg",
  "backdrop_path": "",
  "vote_average": 7.9,
  "release_date": "1981-06-12",
  "genres": [
    "Adventure",
    "Action"
  ],
  "tagline": "The adventure you’ve been waiting for.",
  "featured": false
},
  {
  "id": 76341,
  "title": "Mad Max: Fury Road",
  "type": "movie",
  "media_type": "movie",
  "overview": "In a post-apocalyptic wasteland, Max joins Furiosa and a group of fugitives in a high-speed escape from a tyrannical warlord.",
  "poster_path": "https://image.tmdb.org/t/p/w500/8tZYtuWezp8JbcsvHYO0O46tFbo.jpg",
  "backdrop_path": "",
  "vote_average": 7.6,
  "release_date": "2015-05-13",
  "genres": [
    "Action",
    "Adventure",
    "Science Fiction"
  ],
  "tagline": "What a lovely day.",
  "featured": false
},
  {
  "id": 429,
  "title": "The Good, the Bad and the Ugly",
  "original_title": "Il buono, il brutto, il cattivo",
  "type": "movie",
  "media_type": "movie",
  "overview": "During the American Civil War, three gunslingers search the Southwest for a fortune in stolen gold.",
  "poster_path": "https://image.tmdb.org/t/p/w500/bX2xnavhMYjWDoZp1VM6VnU1xwe.jpg",
  "backdrop_path": "",
  "vote_average": 8.5,
  "release_date": "1966-12-22",
  "genres": [
    "Western"
  ],
  "tagline": "For three men the Civil War wasn't hell. It was practice.",
  "featured": false
},
  {
  "id": 949,
  "title": "Heat",
  "type": "movie",
  "media_type": "movie",
  "overview": "A master thief and a relentless detective become increasingly obsessed with one another as their paths converge in Los Angeles.",
  "poster_path": "https://image.tmdb.org/t/p/w500/rrBuGu0Pjq7Y2BWSI6teGfZzvi.jpg",
  "backdrop_path": "",
  "vote_average": 7.9,
  "release_date": "1995-12-15",
  "genres": [
    "Crime",
    "Drama",
    "Action"
  ],
  "tagline": "A Los Angeles crime saga.",
  "featured": false
},
  {
  "id": 348,
  "title": "Alien",
  "type": "movie",
  "media_type": "movie",
  "overview": "The crew of a commercial starship investigates a distress signal and discovers a deadly life-form aboard their vessel.",
  "poster_path": "https://image.tmdb.org/t/p/w500/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg",
  "backdrop_path": "",
  "vote_average": 8.2,
  "release_date": "1979-05-25",
  "genres": [
    "Horror",
    "Science Fiction"
  ],
  "tagline": "In space no one can hear you scream.",
  "featured": false
},
  {
  "id": 680,
  "title": "Pulp Fiction",
  "type": "movie",
  "media_type": "movie",
  "overview": "The lives of two hitmen, a boxer, a gangster and his wife intertwine through a series of crime stories in Los Angeles.",
  "poster_path": "https://image.tmdb.org/t/p/w500/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg",
  "backdrop_path": "",
  "vote_average": 8.5,
  "release_date": "1994-09-10",
  "genres": [
    "Thriller",
    "Crime"
  ],
  "tagline": "You won't know the facts until you've seen the fiction.",
  "featured": false
},
  {
  "id": 603,
  "title": "The Matrix",
  "type": "movie",
  "media_type": "movie",
  "overview": "A computer hacker learns that reality as he knows it is a simulation and joins a rebellion against the machines controlling humanity.",
  "poster_path": "https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg",
  "backdrop_path": "",
  "vote_average": 8.2,
  "release_date": "1999-03-30",
  "genres": [
    "Action",
    "Science Fiction"
  ],
  "tagline": "Welcome to the Real World.",
  "featured": false
},
  {
  "id": 7345,
  "title": "There Will Be Blood",
  "type": "movie",
  "media_type": "movie",
  "overview": "An ambitious oil prospector builds an empire in early twentieth-century California, allowing greed and obsession to consume him.",
  "poster_path": "https://image.tmdb.org/t/p/w500/fa0RDkAlCec0STeMNAhPaF89q6U.jpg",
  "backdrop_path": "",
  "vote_average": 8.1,
  "release_date": "2007-12-26",
  "genres": [
    "Drama"
  ],
  "tagline": "There will be greed. There will be vengeance.",
  "featured": false
},
  {
  "id": 1091,
  "title": "The Thing",
  "type": "movie",
  "media_type": "movie",
  "overview": "A research team in Antarctica is hunted by a shape-shifting alien that can imitate any living being.",
  "poster_path": "https://image.tmdb.org/t/p/w500/tzGY49kseSE9QAKk47uuDGwnSCu.jpg",
  "backdrop_path": "",
  "vote_average": 8.1,
  "release_date": "1982-06-25",
  "genres": [
    "Horror",
    "Mystery",
    "Science Fiction"
  ],
  "tagline": "Man is the warmest place to hide.",
  "featured": false
},
  {
  "id": 238,
  "title": "The Godfather",
  "original_title": "Крёстный отец",
  "type": "movie",
  "media_type": "movie",
  "overview": "The aging patriarch of a powerful crime family transfers control of his empire to his reluctant youngest son.",
  "poster_path": "https://image.tmdb.org/t/p/w500/3bhkrj58Vtu7enYsRolD1fZdja1.jpg",
  "backdrop_path": "",
  "vote_average": 8.7,
  "release_date": "1972-03-14",
  "genres": [
    "Drama",
    "Crime"
  ],
  "tagline": "An offer you can't refuse.",
  "featured": false
},
  {
  "id": 578,
  "title": "Jaws",
  "type": "movie",
  "media_type": "movie",
  "overview": "A seaside community is terrorized by a great white shark, forcing a police chief, a marine biologist and a fisherman to confront it.",
  "poster_path": "https://image.tmdb.org/t/p/w500/lxM6kqilAdpdhqUl2biYp5frUxE.jpg",
  "backdrop_path": "",
  "vote_average": 7.7,
  "release_date": "1975-06-20",
  "genres": [
    "Horror",
    "Thriller",
    "Adventure"
  ],
  "tagline": "Don't go in the water.",
  "featured": false
},
  {
  "id": 419430,
  "title": "Get Out",
  "original_title": "Прочь",
  "type": "movie",
  "media_type": "movie",
  "overview": "A young Black man visits his white girlfriend's family estate, where a friendly welcome gradually gives way to a disturbing secret.",
  "poster_path": "https://image.tmdb.org/t/p/w500/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg",
  "backdrop_path": "",
  "vote_average": 7.6,
  "release_date": "2017-02-24",
  "genres": [
    "Mystery",
    "Thriller",
    "Horror"
  ],
  "tagline": "Just because you're invited, doesn't mean you're welcome.",
  "featured": false
},
  {
  "id": 496243,
  "title": "Parasite",
  "original_title": "Паразиты",
  "type": "movie",
  "media_type": "movie",
  "overview": "The members of a poor family gradually find work in the home of a wealthy household, with unexpected and dangerous consequences.",
  "poster_path": "https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
  "backdrop_path": "",
  "vote_average": 8.5,
  "release_date": "2019-05-30",
  "genres": [
    "Drama",
    "Thriller",
    "Comedy"
  ],
  "tagline": "Act like you own the place.",
  "featured": false
},
  {
  "id": 694,
  "title": "The Shining",
  "original_title": "Сияние",
  "type": "movie",
  "media_type": "movie",
  "overview": "A writer takes a winter caretaker job at an isolated hotel, where the building's sinister presence begins to affect his family.",
  "poster_path": "https://image.tmdb.org/t/p/w500/xazWoLealQwEgqZ89MLZklLZD3k.jpg",
  "backdrop_path": "",
  "vote_average": 8.2,
  "release_date": "1980-05-23",
  "genres": [
    "Horror",
    "Thriller"
  ],
  "tagline": "A masterpiece of modern horror.",
  "featured": false
},
  {
  "id": 769,
  "title": "Goodfellas",
  "original_title": "Славные парни",
  "type": "movie",
  "media_type": "movie",
  "overview": "The story of Henry Hill and his life in the mob, covering his rise through the criminal underworld and the costs of loyalty and ambition.",
  "poster_path": "https://image.tmdb.org/t/p/w500/6QMSLvU5ziIL2T6VrkaKzN2YkxK.jpg",
  "backdrop_path": "",
  "vote_average": 8.5,
  "release_date": "1990-09-12",
  "genres": [
    "Drama",
    "Crime"
  ],
  "tagline": "Three decades of life in the mafia.",
  "featured": false
},
  {
  "id": 62,
  "title": "2001: A Space Odyssey",
  "original_title": "2001 год: Космическая одиссея",
  "type": "movie",
  "media_type": "movie",
  "overview": "Humanity encounters a mysterious monolith that appears to guide its evolution, leading to a journey beyond known space and time.",
  "poster_path": "https://image.tmdb.org/t/p/w500/ve72VxNqjGM69Uky4WTo2bK6rfq.jpg",
  "backdrop_path": "",
  "vote_average": 8.1,
  "release_date": "1968-04-02",
  "genres": [
    "Science Fiction",
    "Mystery",
    "Adventure"
  ],
  "tagline": "An epic drama of adventure and exploration.",
  "featured": false
}
,
  {
    id: 78,
    title: "Blade Runner",
    original_title: "Бегущий по лезвию",
    type: "movie",
    media_type: "movie",
    overview:
      "In a dystopian future, a former blade runner is brought out of retirement to track down bioengineered beings who have escaped to Earth.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/ewq1lwhOT8GqBcQH1w8D1BagwTh.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/tv8J6uCTKsTlASa8luJqrFiJ1BX.jpg",
    vote_average: 7.9,
    release_date: "1982-06-25",
    genres: ["Science Fiction", "Drama", "Thriller"],
    tagline: "Man has made his match... now it's his problem.",
    featured: false,
  },
  {
    id: 103,
    title: "Taxi Driver",
    original_title: "Таксист",
    type: "movie",
    media_type: "movie",
    overview:
      "A mentally unstable Vietnam War veteran works as a night-time taxi driver in New York City, where the perceived decadence and sleaze feed his urge for violent action.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/ekstpH614fwDX8DUln1a2Opz0N8.jpg",
    backdrop_path:
      "https://image.tmdb.org/t/p/w1280/6aoyUbvu0419XLKLIMoH0TkEicH.jpg",
    vote_average: 8.2,
    release_date: "1976-02-09",
    genres: ["Crime", "Drama"],
    tagline: "On every street in every city, there's a nobody who dreams of being a somebody.",
    featured: false,
  },
  {
    id: 28,
    title: "Apocalypse Now",
    original_title: "Апокалипсис сегодня",
    type: "movie",
    media_type: "movie",
    overview:
      "A U.S. Army captain is sent on a dangerous mission into Cambodia to find and eliminate a renegade colonel during the Vietnam War.",
    poster_path:
      "https://image.tmdb.org/t/p/w500/gQB8Y5RCMkv2zwzFHbUJX3kAhvA.jpg",
    backdrop_path: "",
    vote_average: 8.3,
    release_date: "1979-08-15",
    genres: ["War", "Drama"],
    tagline: "The ultimate war movie experience.",
    featured: false,
  }
];
