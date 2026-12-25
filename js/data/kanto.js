// Approved League workshop. Future templates are excluded.
window.PokeEco.Kanto = {
  "name": "Kanto Pokémon League",
  "sender": "PokéNav Reports",
  "start": {
    "excludeTutorial": true,
    "trigger": "After Oak’s farewell, during free exploration",
    "minutes": 2,
    "title": "Your first victory",
    "message": "Welcome to the Kanto Pokémon League, [Name]!\nEight Badges await you. Win your next battle against a wild Pokémon or a Trainer to take your first step.\nWhen you’re ready, open this mission and tap Next.",
    "goal": {
      "type": "win",
      "count": 1,
      "condition": ""
    },
    "reward": {
      "cash": 200,
      "items": [
        {
          "item": "poke_ball",
          "qty": 5,
          "chance": 100
        }
      ]
    },
    "done": "Your first win is on the record! The League has arranged your first meeting.",
    "button": "Next"
  },
  "gyms": [
    {
      "key": "gym0",
      "name": "Brock",
      "badge": "Boulder",
      "city": "Pewter",
      "cap": 12,
      "intro": "I’m Brock, the Pewter Gym Leader. Professor Oak asked me to check on you.\nI saw that win! You and your partner are off to a good start. Let’s see how you handle a Gym challenge.",
      "road": null,
      "steps": [
        {
          "kind": "task",
          "title": "Battle basics",
          "text": "Brock wants you to practice battling wild Pokémon. Win the fight to earn credit.",
          "goal": {
            "type": "wild",
            "count": 6,
            "condition": ""
          },
          "reward": {
            "cash": 150,
            "items": [
              {
                "item": "poke_ball",
                "qty": 5,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Cam on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Cam",
          "opponent": "Cam",
          "text": "Brock told me about you! Let’s see that first move.",
          "done": "That was quick! I’ll tell Brock.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 0,
          "team": [
            {
              "species": 19
            },
            {
              "species": 10
            }
          ],
          "reward": {
            "cash": 300,
            "items": [
              {
                "item": "potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Rock collector",
          "text": "Brock has sent some Geodude out to train. Catch seven Rock types. Repeat catches count.",
          "goal": {
            "type": "typed",
            "count": 7,
            "condition": "Rock"
          },
          "reward": {
            "cash": 200,
            "items": [
              {
                "item": "potion",
                "qty": 3,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Leah. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Leah",
          "opponent": "Leah",
          "text": "Cam said you were good. Let’s see you get past my defenses.",
          "done": "You found an opening! Brock will be impressed.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 1,
          "team": [
            {
              "species": 27
            },
            {
              "species": 74
            }
          ],
          "reward": {
            "cash": 360,
            "items": [
              {
                "item": "potion",
                "qty": 3,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Type advantage",
          "text": "Look for a weakness before choosing your move. Try Water against Rock or Fire against Grass.",
          "goal": {
            "type": "effective",
            "count": 8,
            "condition": ""
          },
          "reward": {
            "cash": 250,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Brock."
        },
        {
          "kind": "leader",
          "title": "Defeat Brock",
          "opponent": "Brock",
          "text": "Can you break through my rock-hard defense?",
          "done": "Oak was right about you. Take the Boulder Badge!\nIf I need help on a field trip, I’ll send you a message on your PokéNav.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 3,
          "team": [
            {
              "species": 74,
              "moves": [
                "rock_throw",
                "tackle",
                "harden"
              ]
            },
            {
              "species": 95,
              "moves": [
                "tackle",
                "rock_throw",
                "leer"
              ]
            }
          ],
          "reward": {
            "cash": 1000,
            "items": [
              {
                "item": "poke_ball",
                "qty": 8,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "linking_cord",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 4,
            "hp": 1.1,
            "aceStep": 3
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym1",
      "name": "Misty",
      "badge": "Cascade",
      "city": "Cerulean",
      "cap": 16,
      "intro": "I’m Misty, the Cerulean Gym Leader. One Badge already?\nYou’ll need to think on your feet to win the Cascade Badge. Let’s find out how quickly you can change tactics!",
      "road": {
        "title": "On the road to Cerulean",
        "text": "The Cerulean Gym is next. Finish your checklist, then tap Next to meet Misty. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 7,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 5,
            "condition": ""
          },
          {
            "type": "field",
            "count": 3,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 3,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 450,
          "items": [
            {
              "item": "poke_ball",
              "qty": 11,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 1,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Along the water",
          "text": "Catch Water types in the wild or reel them in. Repeat catches count.",
          "goal": {
            "type": "typed",
            "count": 8,
            "condition": "Water"
          },
          "reward": {
            "cash": 225,
            "items": [
              {
                "item": "poke_ball",
                "qty": 6,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Finn on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Finn",
          "opponent": "Finn",
          "text": "Misty says a good switch can save a battle. Ready?",
          "done": "You caught me off guard!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 1,
          "team": [
            {
              "species": 118
            },
            {
              "species": 60
            }
          ],
          "reward": {
            "cash": 420,
            "items": [
              {
                "item": "potion",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "fishing_lure",
                "qty": 10
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Something’s biting",
          "text": "No water nearby? Give wild Pokémon 16 berries instead. If you fish, each Pokémon you reel in counts even if it escapes.",
          "goal": {
            "type": "hook",
            "count": 10,
            "condition": "",
            "alternative": {
              "event": "feed",
              "count": 16,
              "label": "Offer berries to wild Pokémon"
            }
          },
          "reward": {
            "cash": 275,
            "items": [
              {
                "item": "potion",
                "qty": 3,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Marina. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Marina",
          "opponent": "Marina",
          "text": "There’s no time to drift in Cerulean Gym!",
          "done": "You stayed a step ahead. Go show Misty!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 2,
          "team": [
            {
              "species": 120
            },
            {
              "species": 54
            }
          ],
          "reward": {
            "cash": 480,
            "items": [
              {
                "item": "potion",
                "qty": 3,
                "chance": 100
              },
              {
                "item": "fishing_lure",
                "qty": 10
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Perfect timing",
          "text": "Aim for the smallest circle. An Excellent cast counts even if you reel in an item. On land, make 25 Great or Excellent throws instead.",
          "goal": {
            "type": "excellentCast",
            "count": 6,
            "condition": "",
            "alternative": {
              "event": "accurate",
              "count": 25,
              "label": "Land Great or better throws"
            }
          },
          "reward": {
            "cash": 325,
            "items": [
              {
                "item": "poke_ball",
                "qty": 8,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Misty."
        },
        {
          "kind": "leader",
          "title": "Defeat Misty",
          "opponent": "Misty",
          "text": "Think you can keep up with my team?",
          "done": "You turned that battle around beautifully! The Cascade Badge is yours.\nKeep your PokéNav handy. I might need an extra set of eyes by the water.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 4,
          "team": [
            {
              "species": 120,
              "moves": [
                "tackle",
                "water_gun"
              ]
            },
            {
              "species": 54,
              "moves": [
                "scratch",
                "water_gun",
                "tail_whip"
              ]
            },
            {
              "species": 121,
              "moves": [
                "water_gun",
                "confusion",
                "quick_attack"
              ]
            }
          ],
          "reward": {
            "cash": 1500,
            "items": [
              {
                "item": "poke_ball",
                "qty": 9,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "water_stone",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": -1,
            "hp": 1.16,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym2",
      "name": "Lt. Surge",
      "badge": "Thunder",
      "city": "Vermilion",
      "cap": 21,
      "intro": "Lt. Surge, Vermilion Gym Leader! You’ve earned two Badges, Trainer.\nNow show me how you’ve been raising that team of yours!",
      "road": {
        "title": "On the road to Vermilion",
        "text": "The Vermilion Gym is next. Finish your checklist, then tap Next to meet Lt. Surge. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 10,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 7,
            "condition": ""
          },
          {
            "type": "field",
            "count": 4,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 4,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 600,
          "items": [
            {
              "item": "poke_ball",
              "qty": 14,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 1,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Live wires",
          "text": "Lt. Surge wants to see some sparks. Land Electric attacks in battle. Watch for the Electric Pokémon training nearby.",
          "goal": {
            "type": "useMove",
            "count": 10,
            "condition": "Electric"
          },
          "reward": {
            "cash": 300,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Mack on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Mack",
          "opponent": "Mack",
          "text": "Time for a little voltage test!",
          "done": "Looks like you’re charged up!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 2,
          "team": [
            {
              "species": 100
            },
            {
              "species": 25
            }
          ],
          "reward": {
            "cash": 540,
            "items": [
              {
                "item": "potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Training drill",
          "text": "Raise your squad. Each level gained by any party member counts toward your total. Or win 20 wild battles.",
          "goal": {
            "type": "level",
            "count": 12,
            "condition": "",
            "alternative": {
              "event": "wild",
              "count": 20,
              "label": "Win wild battles"
            }
          },
          "reward": {
            "cash": 350,
            "items": [
              {
                "item": "potion",
                "qty": 4,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Rae. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Rae",
          "opponent": "Rae",
          "text": "My team is quick. Try to keep up!",
          "done": "You’re ready for the Lieutenant.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 3,
          "team": [
            {
              "species": 81
            },
            {
              "species": 100
            }
          ],
          "reward": {
            "cash": 600,
            "items": [
              {
                "item": "potion",
                "qty": 3,
                "chance": 100
              },
              {
                "item": "linking_cord",
                "qty": 1
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "After evolution",
          "text": "Finish battles with an evolved Pokémon. A teammate you evolved earlier counts.",
          "goal": {
            "type": "evolvedWin",
            "count": 8,
            "condition": ""
          },
          "reward": {
            "cash": 400,
            "items": [
              {
                "item": "poke_ball",
                "qty": 9,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Lt. Surge."
        },
        {
          "kind": "leader",
          "title": "Defeat Lt. Surge",
          "opponent": "Lt. Surge",
          "text": "Let’s see how you handle a little shock!",
          "done": "You and your team earned this Thunder Badge!\nI’ll give you a shout on the PokéNav next time I need a hand.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 5,
          "team": [
            {
              "species": 100,
              "moves": [
                "tackle",
                "thunder_shock"
              ]
            },
            {
              "species": 25,
              "moves": [
                "quick_attack",
                "thunder_wave",
                "thunder_shock"
              ]
            },
            {
              "species": 26,
              "moves": [
                "spark",
                "quick_attack",
                "tail_whip"
              ]
            }
          ],
          "reward": {
            "cash": 2000,
            "items": [
              {
                "item": "great_ball",
                "qty": 10,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "thunder_stone",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 3,
            "hp": 1.2,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym3",
      "name": "Erika",
      "badge": "Rainbow",
      "city": "Celadon",
      "cap": 26,
      "intro": "Welcome. I’m Erika of Celadon Gym.\nA Trainer who takes the time to know each Pokémon can bring out its best. Shall we begin?",
      "road": {
        "title": "On the road to Celadon",
        "text": "The Celadon Gym is next. Finish your checklist, then tap Next to meet Erika. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 13,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 9,
            "condition": ""
          },
          {
            "type": "field",
            "count": 5,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 5,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 700,
          "items": [
            {
              "item": "poke_ball",
              "qty": 15,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 2,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Berry harvest",
          "text": "Erika needs berries for the Celadon Gym. Each harvest counts once, however many berries you pick. Or give wild Pokémon 18 berries.",
          "goal": {
            "type": "harvest",
            "count": 12,
            "condition": "",
            "alternative": {
              "event": "feed",
              "count": 18,
              "label": "Give berries to wild Pokémon"
            }
          },
          "reward": {
            "cash": 350,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Ivy on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Ivy",
          "opponent": "Ivy",
          "text": "We train among the flowers. Care for a battle?",
          "done": "That was a lovely match.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 3,
          "team": [
            {
              "species": 43
            },
            {
              "species": 69
            }
          ],
          "reward": {
            "cash": 600,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "In the greenery",
          "text": "Look for Grass types on your walks. You can catch the same species more than once.",
          "goal": {
            "type": "typed",
            "count": 13,
            "condition": "Grass"
          },
          "reward": {
            "cash": 400,
            "items": [
              {
                "item": "super_potion",
                "qty": 4,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Rose. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Rose",
          "opponent": "Rose",
          "text": "My Grass Pokémon are tougher than they look.",
          "done": "Erika will want to meet your team.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 4,
          "team": [
            {
              "species": 114
            },
            {
              "species": 102
            }
          ],
          "reward": {
            "cash": 675,
            "items": [
              {
                "item": "super_potion",
                "qty": 3,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Hidden in the grass",
          "text": "Save some berries for the tall grass. Throw a berry into a fresh nest to start it rustling. Or catch 16 Pokémon without battling.",
          "goal": {
            "type": "nest",
            "count": 4,
            "condition": "",
            "alternative": {
              "event": "peaceful",
              "count": 16,
              "label": "Catch without fighting"
            }
          },
          "reward": {
            "cash": 450,
            "items": [
              {
                "item": "poke_ball",
                "qty": 9,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Erika."
        },
        {
          "kind": "leader",
          "title": "Defeat Erika",
          "opponent": "Erika",
          "text": "You’ve looked after your team well. I won’t hold back.",
          "done": "Your Pokémon flourished today. Please accept the Rainbow Badge.\nMay I write to you when I need help in the garden?",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 6,
          "team": [
            {
              "species": 71,
              "moves": [
                "vine_whip",
                "acid"
              ]
            },
            {
              "species": 114,
              "moves": [
                "mega_drain",
                "growl"
              ]
            },
            {
              "species": 45,
              "moves": [
                "razor_leaf",
                "acid",
                "sleep_powder"
              ]
            }
          ],
          "reward": {
            "cash": 2325,
            "items": [
              {
                "item": "great_ball",
                "qty": 10,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 3,
                "chance": 100
              },
              {
                "item": "leaf_stone",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 2,
            "hp": 1.12,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym4",
      "name": "Koga",
      "badge": "Soul",
      "city": "Fuchsia",
      "cap": 31,
      "intro": "I am Koga, Leader of Fuchsia Gym.\nA single well-timed move can decide a battle. Let me see how you choose yours.",
      "road": {
        "title": "On the road to Fuchsia",
        "text": "The Fuchsia Gym is next. Finish your checklist, then tap Next to meet Koga. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 16,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 11,
            "condition": ""
          },
          {
            "type": "field",
            "count": 6,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 6,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 775,
          "items": [
            {
              "item": "poke_ball",
              "qty": 16,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 2,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Venom in the wild",
          "text": "Koga wants you to study Poison types. Even a tiny Bug Pokémon can be part Poison.",
          "goal": {
            "type": "typed",
            "count": 14,
            "condition": "Poison"
          },
          "reward": {
            "cash": 375,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Jin on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Jin",
          "opponent": "Jin",
          "text": "You found me. Can you read my moves?",
          "done": "Sharp eyes, Trainer.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 4,
          "team": [
            {
              "species": 41
            },
            {
              "species": 88
            }
          ],
          "reward": {
            "cash": 675,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "A well-timed move",
          "text": "Inflict poison, paralysis, sleep, a burn or a freeze. Each battle counts once. Or land 30 super effective hits.",
          "goal": {
            "type": "status",
            "count": 15,
            "condition": "",
            "alternative": {
              "event": "effective",
              "count": 30,
              "label": "Land super effective hits"
            }
          },
          "reward": {
            "cash": 425,
            "items": [
              {
                "item": "super_potion",
                "qty": 4,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Kai. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Kai",
          "opponent": "Kai",
          "text": "Don’t let your guard down.",
          "done": "You spotted my trick!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 5,
          "team": [
            {
              "species": 109
            },
            {
              "species": 23
            }
          ],
          "reward": {
            "cash": 725,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "linking_cord",
                "qty": 1
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Safari Challenge",
          "text": "Catch wild Pokémon without entering battle. Berries and any kind of Poké Ball are welcome.",
          "goal": {
            "type": "peaceful",
            "count": 16,
            "condition": ""
          },
          "reward": {
            "cash": 475,
            "items": [
              {
                "item": "poke_ball",
                "qty": 9,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Koga."
        },
        {
          "kind": "leader",
          "title": "Defeat Koga",
          "opponent": "Koga",
          "text": "Watch carefully. My next move may surprise you.",
          "done": "You saw through my strategy. You’ve earned the Soul Badge.\nI’ll send word through your PokéNav when I have a task for you.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 7,
          "team": [
            {
              "species": 109,
              "moves": [
                "sludge",
                "tackle"
              ]
            },
            {
              "species": 89,
              "moves": [
                "sludge",
                "pound"
              ]
            },
            {
              "species": 110,
              "moves": [
                "sludge_bomb",
                "tackle",
                "poison_powder"
              ]
            }
          ],
          "reward": {
            "cash": 2550,
            "items": [
              {
                "item": "great_ball",
                "qty": 10,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "kings_rock",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 4,
            "hp": 1.18,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym5",
      "name": "Sabrina",
      "badge": "Marsh",
      "city": "Saffron",
      "cap": 36,
      "intro": "I’m Sabrina, the Saffron Gym Leader.\nI can see your first move. I wonder what you’ll do when it fails.",
      "road": {
        "title": "On the road to Saffron",
        "text": "The Saffron Gym is next. Finish your checklist, then tap Next to meet Sabrina. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 19,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 13,
            "condition": ""
          },
          {
            "type": "field",
            "count": 7,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 7,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 825,
          "items": [
            {
              "item": "poke_ball",
              "qty": 16,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 1,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Mind over matter",
          "text": "Sabrina wants you to practice Psychic attacks. Any Pokémon that knows one can help.",
          "goal": {
            "type": "useMove",
            "count": 16,
            "condition": "Psychic"
          },
          "reward": {
            "cash": 400,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Lin on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Lin",
          "opponent": "Lin",
          "text": "I know which Pokémon you’ll send out.",
          "done": "So much for my prediction!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 5,
          "team": [
            {
              "species": 96
            },
            {
              "species": 64
            }
          ],
          "reward": {
            "cash": 700,
            "items": [
              {
                "item": "super_potion",
                "qty": 1,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Perfect focus",
          "text": "Land five Great or Excellent throws in a row, or twenty in total. A miss resets only the streak.",
          "goal": {
            "type": "streak",
            "count": 5,
            "condition": "Great or better",
            "alternative": {
              "event": "accurate",
              "count": 20,
              "label": "Land Great or better throws in total"
            }
          },
          "reward": {
            "cash": 450,
            "items": [
              {
                "item": "super_potion",
                "qty": 4,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Ty. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Ty",
          "opponent": "Ty",
          "text": "I’ve prepared for your first move. And your second.",
          "done": "You changed your plan just in time.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 6,
          "team": [
            {
              "species": 79
            },
            {
              "species": 122
            }
          ],
          "reward": {
            "cash": 750,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Read the battle",
          "text": "Choose a Psychic-type teammate to land the winning blow. Any move counts.",
          "goal": {
            "type": "typedWin",
            "count": 18,
            "condition": "Psychic"
          },
          "reward": {
            "cash": 475,
            "items": [
              {
                "item": "poke_ball",
                "qty": 8,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Sabrina."
        },
        {
          "kind": "leader",
          "title": "Defeat Sabrina",
          "opponent": "Sabrina",
          "text": "You’ve learned to change course. So have I.",
          "done": "I didn’t foresee that ending. You deserve the Marsh Badge.\nI’ll reach out on your PokéNav when I need your insight.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 8,
          "team": [
            {
              "species": 64,
              "moves": [
                "confusion",
                "hypnosis"
              ]
            },
            {
              "species": 122,
              "moves": [
                "headbutt",
                "confusion"
              ]
            },
            {
              "species": 65,
              "moves": [
                "psybeam",
                "recover",
                "confusion"
              ]
            }
          ],
          "reward": {
            "cash": 2725,
            "items": [
              {
                "item": "ultra_ball",
                "qty": 9,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "moon_stone",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 3,
            "hp": 1.22,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym6",
      "name": "Blaine",
      "badge": "Volcano",
      "city": "Cinnabar",
      "cap": 42,
      "intro": "Blaine’s the name! Welcome to the Cinnabar Gym challenge.\nMy first question for you is simple. Can your team stand the heat?",
      "road": {
        "title": "On the road to Cinnabar",
        "text": "The Cinnabar Gym is next. Finish your checklist, then tap Next to meet Blaine. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 22,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 15,
            "condition": ""
          },
          {
            "type": "field",
            "count": 8,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 8,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 850,
          "items": [
            {
              "item": "poke_ball",
              "qty": 16,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 2,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "Turn up the heat",
          "text": "Blaine’s warm-up is simple. Land Fire attacks with any member of your team.",
          "goal": {
            "type": "useMove",
            "count": 18,
            "condition": "Fire"
          },
          "reward": {
            "cash": 425,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Ashby on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Ashby",
          "opponent": "Ashby",
          "text": "Blaine likes to start with a warm-up!",
          "done": "You handled the heat!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 6,
          "team": [
            {
              "species": 37
            },
            {
              "species": 58
            }
          ],
          "reward": {
            "cash": 725,
            "items": [
              {
                "item": "super_potion",
                "qty": 1,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Unusual specimens",
          "text": "Study the extremes. Catch extra-small or extra-large Pokémon of any species. Or catch 40 Pokémon of any size.",
          "goal": {
            "type": "size",
            "count": 12,
            "condition": "XS or XL",
            "alternative": {
              "event": "catch",
              "count": 40,
              "label": "Catch Pokémon of any size"
            }
          },
          "reward": {
            "cash": 450,
            "items": [
              {
                "item": "super_potion",
                "qty": 4,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Sol. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Sol",
          "opponent": "Sol",
          "text": "Ready for a real Cinnabar test?",
          "done": "That was quite an answer!",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 7,
          "team": [
            {
              "species": 77
            },
            {
              "species": 218
            }
          ],
          "reward": {
            "cash": 750,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "linking_cord",
                "qty": 1
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Professor Blaine",
          "text": "Answer Blaine’s questions here in the League chat. You can come back at any time. Wrong answers never erase correct ones.",
          "goal": {
            "type": "quiz",
            "count": 10,
            "condition": "Kanto League chat"
          },
          "reward": {
            "cash": 500,
            "items": [
              {
                "item": "poke_ball",
                "qty": 8,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Blaine."
        },
        {
          "kind": "leader",
          "title": "Defeat Blaine",
          "opponent": "Blaine",
          "text": "Time for the final question, Trainer!",
          "done": "Full marks! Take this Volcano Badge.\nWatch your PokéNav. I’ve got a few more questions for you someday!",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 9,
          "team": [
            {
              "species": 58,
              "moves": [
                "bite",
                "flame_wheel"
              ]
            },
            {
              "species": 78,
              "moves": [
                "flame_wheel",
                "quick_attack"
              ]
            },
            {
              "species": 126,
              "moves": [
                "flamethrower",
                "leer"
              ]
            },
            {
              "species": 59,
              "moves": [
                "flamethrower",
                "bite"
              ]
            }
          ],
          "reward": {
            "cash": 2800,
            "items": [
              {
                "item": "ultra_ball",
                "qty": 8,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "fire_stone",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 5,
            "hp": 1.28,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    },
    {
      "key": "gym7",
      "name": "Giovanni",
      "badge": "Earth",
      "city": "Viridian",
      "cap": 50,
      "intro": "I’m Giovanni, Leader of Viridian Gym. You’ve earned seven Badges.\nHere, every member of your team must pull their weight. Show me how far you’ve come.",
      "road": {
        "title": "On the road to Viridian",
        "text": "The Viridian Gym is next. Finish your checklist, then tap Next to meet Giovanni. A wider variety of repeat catches also counts for the species goal.",
        "goals": [
          {
            "type": "catch",
            "count": 25,
            "condition": ""
          },
          {
            "type": "wild",
            "count": 17,
            "condition": ""
          },
          {
            "type": "field",
            "count": 9,
            "condition": ""
          },
          {
            "type": "dex",
            "count": 9,
            "condition": ""
          },
          {
            "type": "side",
            "count": 1,
            "condition": ""
          }
        ],
        "reward": {
          "cash": 850,
          "items": [
            {
              "item": "poke_ball",
              "qty": 15,
              "chance": 100
            },
            {
              "item": "revive",
              "qty": 2,
              "chance": 100
            }
          ]
        },
        "notes": "All five goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "A formidable team",
          "text": "Your team’s past training counts. Check your party, PC and Care Centre for Pokémon that have already reached the required level.",
          "goal": {
            "type": "trained",
            "count": 6,
            "condition": "Level 35 or higher"
          },
          "reward": {
            "cash": 425,
            "items": [
              {
                "item": "poke_ball",
                "qty": 6,
                "chance": 100
              }
            ]
          },
          "done": "Your first exercise is complete. Look for Ace on the map."
        },
        {
          "kind": "trainer",
          "title": "Defeat Ace",
          "opponent": "Ace",
          "text": "Seven Badges won’t win this match for you.",
          "done": "You fight like a worthy challenger.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 7,
          "team": [
            {
              "species": 28
            },
            {
              "species": 51
            }
          ],
          "reward": {
            "cash": 725,
            "items": [
              {
                "item": "super_potion",
                "qty": 1,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Stand your ground",
          "text": "Win battles by landing the final blow with a Ground-type move. Any teammate can use it. Look for the Sandshrew training nearby.",
          "goal": {
            "type": "moveWin",
            "count": 21,
            "condition": "Ground"
          },
          "reward": {
            "cash": 450,
            "items": [
              {
                "item": "super_potion",
                "qty": 3,
                "chance": 100
              }
            ]
          },
          "done": "Your next opponent is Rex. Look for the mark above their head."
        },
        {
          "kind": "trainer",
          "title": "Defeat Rex",
          "opponent": "Rex",
          "text": "One last match before the Leader. Make it count.",
          "done": "No question about it. You’re ready.",
          "retry": "Let’s try that again when your team is ready.",
          "bonus": 8,
          "team": [
            {
              "species": 105
            },
            {
              "species": 111
            }
          ],
          "reward": {
            "cash": 750,
            "items": [
              {
                "item": "super_potion",
                "qty": 2,
                "chance": 100
              }
            ]
          }
        },
        {
          "kind": "task",
          "title": "Superior strength",
          "text": "Defeat opponents whose level exceeds that of the Pokémon landing the final blow. Wild and Trainer opponents both count. Or land 50 super effective hits.",
          "goal": {
            "type": "stronger",
            "count": 20,
            "condition": "",
            "alternative": {
              "event": "effective",
              "count": 50,
              "label": "Land super effective hits"
            }
          },
          "reward": {
            "cash": 475,
            "items": [
              {
                "item": "poke_ball",
                "qty": 7,
                "chance": 100
              }
            ]
          },
          "done": "Your Gym challenge is ready. Tap Next to meet Giovanni."
        },
        {
          "kind": "leader",
          "title": "Defeat Giovanni",
          "opponent": "Giovanni",
          "text": "No more tests. Face me for your eighth Badge.",
          "done": "The Earth Badge is yours. Your team has earned my respect.\nI may have work for a Trainer of your caliber. I’ll be in touch.",
          "retry": "Regroup with your team, then come back. I’ll be here.",
          "bonus": 10,
          "team": [
            {
              "species": 51,
              "moves": [
                "mud_slap",
                "slash"
              ]
            },
            {
              "species": 31,
              "moves": [
                "dig_move",
                "poison_sting"
              ]
            },
            {
              "species": 34,
              "moves": [
                "dig_move",
                "sludge"
              ]
            },
            {
              "species": 112,
              "moves": [
                "rock_slide",
                "tackle"
              ]
            },
            {
              "species": 115,
              "moves": [
                "body_slam",
                "bite"
              ]
            }
          ],
          "reward": {
            "cash": 2825,
            "items": [
              {
                "item": "ultra_ball",
                "qty": 8,
                "chance": 100
              },
              {
                "item": "revive",
                "qty": 2,
                "chance": 100
              },
              {
                "item": "master_ball",
                "qty": 1
              }
            ]
          },
          "training": {
            "offset": 4,
            "hp": 1.18,
            "aceStep": 1
          }
        }
      ],
      "notes": ""
    }
  ],
  "unlocks": [
    {
      "gym": "gym0",
      "feature": "Idle Modes",
      "sender": "Professor Oak",
      "minutes": 3,
      "trigger": "Read Oak’s final message to reveal Idle Modes in PokéNav. Keep the tab hidden until then.",
      "text": "Brock told me about your battle, [Name]. He says you and your Pokémon are starting to move as a team!\nEven a good Trainer needs time away from the screen. I’ve upgraded your PokéNav with Idle Modes.\nChoose an activity, then put your PokéNav away. While you’re busy, your team can train or explore alongside you.\nOpen Idle Modes when you’re ready. I’d love to hear what they discover!",
      "enabled": true
    },
    {
      "gym": "gym1",
      "feature": "Fossil Maniac",
      "sender": "Fossil Maniac",
      "minutes": 15,
      "trigger": "Persistent visitor at the next quiet moment. First conversation opens A Spiral in Stone.",
      "text": "Have a look at this spiral. Can you believe a Pokémon once lived inside it?\nI’m studying the Pokémon that lived here long ago. Would you help me compare a few clues?",
      "enabled": true
    },
    {
      "gym": "gym2",
      "feature": "The Sound of Sleep",
      "sender": "Professor Oak",
      "minutes": 0,
      "trigger": "Enable sleeping Snorlax only from the Thunder Badge onward. Start research once on the first tap. Respect existing flutes.",
      "text": "A sleeping Snorlax? They can sleep through almost anything!\nLet’s study how other Pokémon sleep. We might discover a sound that wakes it.",
      "enabled": true
    },
    {
      "gym": "gym3",
      "feature": "Traveling Chef",
      "sender": "Traveling Chef",
      "minutes": 0,
      "trigger": "Appear after the next berry harvest. Introduce cooking and bait.",
      "text": "Those berries smell wonderful! Ever wondered what your Pokémon might like for lunch?\nBring a few to my kitchen. I’ll show you what we can make.",
      "enabled": true
    },
    {
      "gym": "gym4",
      "feature": "Care Centre eggs",
      "sender": "Traveling Caretaker",
      "minutes": 0,
      "trigger": "Offer the egg lesson at the next Care Centre visit. Keep ordinary care available earlier.",
      "text": "It’s lovely to see you again! A pair of Pokémon staying with me left a little surprise.\nWould you like to learn how to care for an Egg?",
      "enabled": true
    },
    {
      "gym": "gym5",
      "feature": "",
      "sender": "",
      "minutes": 0,
      "trigger": "",
      "text": "",
      "enabled": false
    },
    {
      "gym": "gym6",
      "feature": "",
      "sender": "",
      "minutes": 0,
      "trigger": "",
      "text": "",
      "enabled": false
    },
    {
      "gym": "gym7",
      "feature": "",
      "sender": "",
      "minutes": 0,
      "trigger": "",
      "text": "",
      "enabled": false
    }
  ],
  "scheduler": {
    "minimum": 5,
    "limit": 3,
    "chances": [
      25,
      12,
      5
    ],
    "onePerSender": true,
    "readFirst": true,
    "delete": true,
    "auto": true,
    "avoidRepeats": true,
    "bonusPerCatch": 2,
    "baseBalls": 3,
    "request": "If no sidequest is available for the League checklist, ask a defeated Leader for one after the global five-minute gap. Count a sidequest completed during this leg, even if assigned earlier. When all slots are full, finish or delete a sidequest first.",
    "notes": "No personal cooldown. One roll across all contacts per interval. No offline catch-up. Deleting a request gives no rewards and cannot force another roll."
  },
  "pools": [
    {
      "id": "bug_catcher",
      "name": "Bug Catcher",
      "gate": "First Bug Catcher victory, independent of the League",
      "message": "I’ve got a blank page in my sketchbook! Can you help me fill it?",
      "thanks": "That’s just what I needed! I’m drawing it now.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 2,
          "condition": "Bug",
          "weight": 1
        },
        {
          "type": "species",
          "count": 1,
          "condition": "Caterpie, Weedle, Ledyba, Spinarak, Wurmple",
          "weight": 1
        },
        {
          "type": "different",
          "count": 3,
          "condition": "Bug",
          "weight": 1
        },
        {
          "type": "size",
          "count": 1,
          "condition": "XS or XL Bug",
          "weight": 1
        },
        {
          "type": "source",
          "count": 1,
          "condition": "Bug from Headbutt or Cut",
          "weight": 1
        }
      ],
      "cashMin": 115,
      "cashMax": 230,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 3,
          "chance": 74
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "lure_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": "First page fixed at two Bug catches for seven Poké Balls plus money. Add variety from page two."
    },
    {
      "id": "gym0",
      "name": "Brock",
      "gate": "After earning the Boulder Badge",
      "message": "I’m putting together a field guide for my Gym. Would you check something for me?",
      "thanks": "That matches my notes. Thanks for the fieldwork!",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 3,
          "condition": "Rock or Ground",
          "weight": 1
        },
        {
          "type": "smash",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "wild",
          "count": 5,
          "condition": "",
          "weight": 1
        },
        {
          "type": "size",
          "count": 1,
          "condition": "XL Rock",
          "weight": 1
        },
        {
          "type": "wild",
          "count": 6,
          "condition": "",
          "weight": 0.45
        },
        {
          "type": "typed",
          "count": 7,
          "condition": "Rock",
          "weight": 0.45
        },
        {
          "type": "effective",
          "count": 8,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 150,
      "cashMax": 300,
      "rewards": [
        {
          "item": "potion",
          "qty": 2,
          "chance": 74
        },
        {
          "item": "great_ball",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "heavy_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym1",
      "name": "Misty",
      "gate": "After earning the Cascade Badge",
      "message": "I’m keeping a record of what’s biting. Got a minute to help?",
      "thanks": "That’s going straight into my fishing log!",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 3,
          "condition": "Water",
          "weight": 1
        },
        {
          "type": "hook",
          "count": 5,
          "condition": "",
          "weight": 1
        },
        {
          "type": "great",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "size",
          "count": 1,
          "condition": "XL Water",
          "weight": 1
        },
        {
          "type": "species",
          "count": 1,
          "condition": "Goldeen, Magikarp, Tentacool",
          "weight": 1
        },
        {
          "type": "typed",
          "count": 8,
          "condition": "Water",
          "weight": 0.45
        },
        {
          "type": "hook",
          "count": 10,
          "condition": "",
          "weight": 0.45
        },
        {
          "type": "excellentCast",
          "count": 6,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 180,
      "cashMax": 360,
      "rewards": [
        {
          "item": "fishing_lure",
          "qty": 5,
          "chance": 74
        },
        {
          "item": "net_ball",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "lure_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym2",
      "name": "Lt. Surge",
      "gate": "After earning the Thunder Badge",
      "message": "Time for a training drill! Show me what your squad can do.",
      "thanks": "Now that’s how you get a team moving!",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 2,
          "condition": "Electric",
          "weight": 1
        },
        {
          "type": "level",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "evolvedWin",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "useMove",
          "count": 5,
          "condition": "Electric",
          "weight": 1
        },
        {
          "type": "useMove",
          "count": 10,
          "condition": "Electric",
          "weight": 0.45
        },
        {
          "type": "level",
          "count": 12,
          "condition": "",
          "weight": 0.45
        },
        {
          "type": "evolvedWin",
          "count": 14,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 205,
      "cashMax": 410,
      "rewards": [
        {
          "item": "paralyze_heal",
          "qty": 2,
          "chance": 74
        },
        {
          "item": "great_ball",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "fast_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym3",
      "name": "Erika",
      "gate": "After earning the Rainbow Badge",
      "message": "I’d be grateful for a little help with my garden notes.",
      "thanks": "How lovely! Thank you for taking such care.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 3,
          "condition": "Grass",
          "weight": 1
        },
        {
          "type": "harvest",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "feed",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "species",
          "count": 1,
          "condition": "Oddish, Bellsprout, Hoppip",
          "weight": 1
        },
        {
          "type": "harvest",
          "count": 12,
          "condition": "",
          "weight": 0.45
        },
        {
          "type": "typed",
          "count": 13,
          "condition": "Grass",
          "weight": 0.45
        },
        {
          "type": "nest",
          "count": 4,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 220,
      "cashMax": 440,
      "rewards": [
        {
          "item": "razz_berry",
          "qty": 3,
          "chance": 70
        },
        {
          "item": "pinap_berry",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "nest_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 2
        },
        {
          "item": "silver_berry",
          "qty": 1,
          "chance": 1
        },
        {
          "item": "golden_berry",
          "qty": 1,
          "chance": 1
        }
      ],
      "notes": ""
    },
    {
      "id": "gym4",
      "name": "Koga",
      "gate": "After earning the Soul Badge",
      "message": "I have a test of patience for you. Are you ready?",
      "thanks": "Your patience paid off. Well done.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 3,
          "condition": "Poison",
          "weight": 1
        },
        {
          "type": "status",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "night",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "typed",
          "count": 14,
          "condition": "Poison",
          "weight": 0.45
        },
        {
          "type": "status",
          "count": 15,
          "condition": "",
          "weight": 0.45
        },
        {
          "type": "peaceful",
          "count": 16,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 240,
      "cashMax": 480,
      "rewards": [
        {
          "item": "antidote",
          "qty": 3,
          "chance": 74
        },
        {
          "item": "full_heal",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "dusk_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym5",
      "name": "Sabrina",
      "gate": "After earning the Marsh Badge",
      "message": "I have a prediction. Will you help me put it to the test?",
      "thanks": "Interesting. You’ve given me plenty to think about.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 2,
          "condition": "Psychic",
          "weight": 1
        },
        {
          "type": "streak",
          "count": 5,
          "condition": "Nice or better",
          "weight": 1
        },
        {
          "type": "finish",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "useMove",
          "count": 16,
          "condition": "Psychic",
          "weight": 0.45
        },
        {
          "type": "streak",
          "count": 5,
          "condition": "Great or better",
          "weight": 0.45
        },
        {
          "type": "typedWin",
          "count": 18,
          "condition": "Psychic",
          "weight": 0.45
        }
      ],
      "cashMin": 260,
      "cashMax": 520,
      "rewards": [
        {
          "item": "awakening",
          "qty": 2,
          "chance": 74
        },
        {
          "item": "great_ball",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "moon_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym6",
      "name": "Blaine",
      "gate": "After earning the Volcano Badge",
      "message": "Pop quiz! You’ll have to go out in the field for this one.",
      "thanks": "Correct! You’ve earned top marks.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 2,
          "condition": "Fire",
          "weight": 1
        },
        {
          "type": "effective",
          "count": 8,
          "condition": "",
          "weight": 1
        },
        {
          "type": "wild",
          "count": 6,
          "condition": "",
          "weight": 1
        },
        {
          "type": "useMove",
          "count": 18,
          "condition": "Fire",
          "weight": 0.45
        },
        {
          "type": "size",
          "count": 12,
          "condition": "XS or XL",
          "weight": 0.45
        }
      ],
      "cashMin": 290,
      "cashMax": 580,
      "rewards": [
        {
          "item": "great_ball",
          "qty": 3,
          "chance": 74
        },
        {
          "item": "hyper_potion",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "timer_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    },
    {
      "id": "gym7",
      "name": "Giovanni",
      "gate": "After earning the Earth Badge",
      "message": "I have a job that calls for an experienced Trainer.",
      "thanks": "Excellent. I knew I could count on you.",
      "enabled": true,
      "tasks": [
        {
          "type": "typed",
          "count": 3,
          "condition": "Ground",
          "weight": 1
        },
        {
          "type": "evolvedWin",
          "count": 5,
          "condition": "",
          "weight": 1
        },
        {
          "type": "finish",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "wild",
          "count": 8,
          "condition": "",
          "weight": 1
        },
        {
          "type": "moveWin",
          "count": 21,
          "condition": "Ground",
          "weight": 0.45
        },
        {
          "type": "stronger",
          "count": 20,
          "condition": "",
          "weight": 0.45
        }
      ],
      "cashMin": 310,
      "cashMax": 620,
      "rewards": [
        {
          "item": "ultra_ball",
          "qty": 2,
          "chance": 74
        },
        {
          "item": "revive",
          "qty": 2,
          "chance": 13
        },
        {
          "item": "heavy_ball",
          "qty": 1,
          "chance": 10
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ],
      "notes": ""
    }
  ],
  "finish": "Eight Badges! Your name is on the Kanto League register, [Name]. Every Gym Leader in Kanto has recognized your team."
};
window.PokeEco.Kanto.questions = [
 ['Which of these evolves with a Water Stone?',['Psyduck','Shellder','Tentacool'],'Shellder','A Water Stone turns Shellder into Cloyster.'],
 ['A wild Geodude appears. Which attack is super effective?',['Water Gun','Ember','Thunder Shock'],'Water Gun','Water is strong against both Rock and Ground.'],
 ['Which Pokémon can appear when you stand still?',['Abra','Rapidash','Tentacruel'],'Abra','Waiting quietly can bring Abra out.'],
 ['Which berry discourages attacks during a catch?',['Razz','Pinap','Nanab'],'Nanab','A Nanab Berry helps calm a restless Pokémon.'],
 ['Which type ignores Electric attacks?',['Water','Ground','Flying'],'Ground','Ground types are immune to Electric moves.'],
 ['Which item brings a fainted teammate back?',['Potion','Antidote','Revive'],'Revive','A Revive restores a fainted teammate’s HP.'],
 ['Which of these Pokémon is part Poison type?',['Bulbasaur','Squirtle','Charmander'],'Bulbasaur','Bulbasaur is both Grass and Poison.'],
 ['Which field move can shake a Pokémon out of a tree?',['Surf','Headbutt','Dig'],'Headbutt','Headbutt can reveal a Pokémon in the branches.'],
 ['Which stone evolves Pikachu?',['Thunder Stone','Fire Stone','Moon Stone'],'Thunder Stone','Pikachu can become Raichu with a Thunder Stone.'],
 ['Last question! What type of move is strong against a pure Fire type?',['Bug','Ice','Rock'],'Rock','Rock, Water and Ground moves are all super effective against Fire.']
];
