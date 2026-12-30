// Approved League workshop. Future templates are excluded.
window.PokeEco.Kanto = {
  "name": "Kanto Pokémon League",
  "sender": "PokéNav Reports",
  "start": {
    "excludeTutorial": true,
    "trigger": "After Oak’s farewell, during free exploration",
    "minutes": 2,
    "title": "Your first victory",
    "message": "Welcome to the Kanto Pokémon League, [Name]!\nEight Badges await you. Explore 1 km on foot and win a battle against a wild Pokémon or a Trainer.\nWhen you’re ready, open this mission and tap Next.",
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
      "intro": "I’m Brock, the Pewter Gym Leader. Professor Oak asked me to see how you’re doing. I caught the end of that battle!\nSee this groove in the rock? Water carved it. My Rock types can shrug off a Normal hit, but a Water move finds the cracks.\nA Badge opens up new challenges. Let’s start with six wins against wild Pokémon. Claim your reward in Missions to challenge Cam.",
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
          "text": "Cam here! Brock had me start with wild battles too. Trouble is, a Trainer can change plans halfway through. Ready?",
          "done": "You kept your head! Collect your win in Missions, then catch seven Rock types for Leah.\nI’ll go tell her to get her field guide ready.",
          "retry": "Ready for another go? Try a different opening this time. I might do the same!",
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
          },
          "fieldSprite": "pewter_camper"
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
          "text": "I’m Leah. Seven Rock types! Did you notice how two can look alike and still have different weaknesses?",
          "done": "That’s the idea! After you collect this win in Missions, practice landing super-effective hits.\nI’ll head back to the Gym. Brock wants the next battle himself!",
          "retry": "Think about the type of each move before you pick it. Let’s give it another try!",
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
          },
          "fieldSprite": "pewter_picnicker"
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
          "text": "Eight super-effective hits. Now let’s see if you can spot an opening against me!",
          "done": "Oak’s going to smile when I tell him. You’ve earned the Boulder Badge!\nI’ve healed your team. Collect your Boulder Badge in Missions.\nI’ll head back to Pewter and tell Oak how you did. Keep your PokéNav handy for my field trips!",
          "retry": "Back on your feet? Good. Take your time picking that first move.",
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
      "notes": "",
      "greeting": "I just got back from a field trip with Cam and Leah. How’s your team?",
      "topics": [
        [
          "Training tip",
          "Look at the type of the move itself. Even a Pokémon that isn’t a Water type might know a Water move."
        ],
        [
          "Trail cooking",
          "Cam always asks how much stew I make for a hike. Enough for one more person than we’ve got. Someone always follows the smell."
        ]
      ]
    },
    {
      "key": "gym1",
      "name": "Misty",
      "badge": "Cascade",
      "city": "Cerulean",
      "cap": 16,
      "intro": "I’m Misty, Leader of the Cerulean Gym. I was going to race you to the far bank, but I’ve got a better idea.\nWater types are my specialty! I love watching a Fire attack fizzle out against them. An Electric move, though? That gets my attention!\nCatch eight Water types. See how differently they move? Finn will test what you’ve learned.",
      "road": {
        "title": "On the road to Cerulean",
        "text": "The Cerulean Gym is next. Finish your checklist, then tap Next to meet Misty. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Finn here! You’ve been watching Water types. Think you can keep up with mine?",
          "done": "You got me! Collect this win in Missions and pick your next drill. You can reel in Pokémon or offer them berries.\nI’m off to help Marina set up. See you by the water!",
          "retry": "This time, watch the pace of the battle. Ready for another lap?",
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
          },
          "fieldSprite": "gym_swimmer_m_land",
          "waterSprite": "gym_swimmer_m_water"
        },
        {
          "kind": "task",
          "title": "Something’s biting",
          "text": "Which would you like to practice? Reel in 10 Pokémon or feed wild Pokémon 16 berries. Choose one below to begin.",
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
          "text": "I’m Marina. A fish taking the bait, a Trainer letting their guard down… it’s all about timing. Shall we?",
          "done": "Right on cue! Collect your win in Missions, then choose between casting a line and throwing Poké Balls.\nI’ll let Misty know she’s got some competition!",
          "retry": "Try slowing down just a little. You’ve got time to choose your move.",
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
          },
          "fieldSprite": "pewter_picnicker"
        },
        {
          "kind": "task",
          "title": "Perfect timing",
          "text": "Let’s work on your aim. Pick 6 Excellent casts or 25 Great or Excellent throws. An Excellent cast counts even if you reel in an item.",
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
          "text": "My trainees say you’ve got great timing. Let’s see how you handle a change of pace!",
          "done": "Well, you made quite a splash! The Cascade Badge is yours.\nI’ve healed your team. Collect your Cascade Badge in Missions.\nI promised Finn a race back to the pool. I’ll call you next time I need a hand by the water!",
          "retry": "The best swimmers know when to come up for air. Ready to dive back in?",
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
      "notes": "",
      "greeting": "Just finished a race with Finn. What’s up?",
      "topics": [
        [
          "Training tip",
          "Try a Grass or Electric move against Water types. Check their second type, too. Ground types won’t feel a spark!"
        ],
        [
          "By the pool",
          "Finn insists he can swim faster than me. Funny how he always remembers an errand just before we race."
        ]
      ]
    },
    {
      "key": "gym2",
      "name": "Lt. Surge",
      "badge": "Thunder",
      "city": "Vermilion",
      "cap": 21,
      "intro": "Lt. Surge, Vermilion Gym! First drill, land ten Electric attacks.\nAn Electric attack can bring a Flying type down in a flash. Try that on a Ground type and you won’t even get a spark!\nA hit counts even if it doesn’t knock them out. Mack’s up once you’ve got the hang of it.",
      "road": {
        "title": "On the road to Vermilion",
        "text": "The Vermilion Gym is next. Finish your checklist, then tap Next to meet Lt. Surge. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Mack reporting! Ten hits on the board. Let’s see you pick the right target under pressure.",
          "done": "You passed! Collect your win in Missions. Next drill is twenty victories against wild Pokémon.\nI’ll head back and put Rae on standby.",
          "retry": "Ready for round two? Save a move for the end of the fight.",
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
          },
          "fieldSprite": "gym_sailor"
        },
        {
          "kind": "task",
          "title": "Field drill",
          "text": "Lt. Surge wants you to put your team through its paces. Win 20 wild battles.",
          "goal": {
            "type": "wild",
            "count": 20,
            "condition": ""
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
          "text": "Rae here. Twenty wins is a long patrol. Let’s see what you’ve got left!",
          "done": "You’ve got stamina! Collect this win in Missions, then let an evolved Pokémon land the finishing blows.\nI’ll go give the Lieutenant your report.",
          "retry": "Welcome back! Keep an eye on your team’s health this time.",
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
          },
          "fieldSprite": "gym_gentleman"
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
          "text": "That’s my whole training course behind you. One more test, Trainer. Me!",
          "done": "Good work, Trainer! I’m proud to award you the Thunder Badge.\nI’ve healed your team. Collect your Thunder Badge in Missions.\nI’m off to drill my trainees. Keep your PokéNav on. You’re just the Trainer I need for field exercises!",
          "retry": "Regrouped and ready? Good. Let’s put that new plan to work!",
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
      "notes": "",
      "greeting": "Good timing, Trainer! We’ve just broken for lunch.",
      "topics": [
        [
          "Training tip",
          "Ground types shrug off Electric moves. Pack a second kind of attack before you head out."
        ],
        [
          "Morning drills",
          "Mack’s alarm broke. Rae offered to wake him with a little spark. He’s been up early ever since."
        ]
      ]
    },
    {
      "key": "gym3",
      "name": "Erika",
      "badge": "Rainbow",
      "city": "Celadon",
      "cap": 26,
      "intro": "I’m Erika of the Celadon Gym. Listen… the garden gets very quiet when a stranger arrives.\nA blade of grass can split a stone. That’s what I love about Grass types. Even a little sprout can have the upper hand against Rock.\nOffer wild Pokémon eighteen berries. Give them time to come closer. Ivy will meet you afterward.",
      "road": {
        "title": "On the road to Celadon",
        "text": "The Celadon Gym is next. Finish your checklist, then tap Next to meet Erika. Check your species objective below before you start catching.",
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
            "distinctCount": 30,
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
        "notes": "All six goals start fresh. They can be completed in any order."
      },
      "steps": [
        {
          "kind": "task",
          "title": "A little kindness",
          "text": "Erika wants you to earn the trust of wild Pokémon. Feed them 18 berries in total.",
          "goal": {
            "type": "feed",
            "count": 18,
            "condition": ""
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
          "text": "I’m Ivy. I saw how patiently you offered those berries. Shall we see how you handle a battle?",
          "done": "Beautifully done. Collect your win in Missions, then look for thirteen Grass types to catch.\nI promised Rose I’d help water the garden. I’ll tell her you’re coming.",
          "retry": "Every garden needs a little time. Shall we try again?",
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
          },
          "fieldSprite": "gym_beauty"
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
          "text": "I’m Rose. I can tell which Grass types have visited by the leaves on the path. Can you tell how I’ll battle?",
          "done": "You read me perfectly! Collect your win in Missions. Next, catch sixteen Pokémon without starting a battle.\nI’ll put the kettle on for Erika. She’ll be expecting you.",
          "retry": "You came back! Let’s try a different approach together.",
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
          },
          "fieldSprite": "gym_cooltrainer_f"
        },
        {
          "kind": "task",
          "title": "A gentle approach",
          "text": "Put that trust to work. Catch 16 Pokémon without battling them.",
          "goal": {
            "type": "peaceful",
            "count": 16,
            "condition": ""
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
          "text": "The garden is quiet again. Even the shy ones have come to watch our battle.",
          "done": "What a lovely battle. Please accept the Rainbow Badge.\nI’ve healed your team. Collect your Rainbow Badge in Missions.\nI must get back to my flowers. I’ll write when I need a little help in the garden.",
          "retry": "Welcome back. Take a breath. We’ll begin when you’re ready.",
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
      "notes": "",
      "greeting": "I’m trimming the last few stems. How lovely to hear from you!",
      "topics": [
        [
          "Training tip",
          "For a peaceful catch, try a Razz Berry before throwing a ball. Starting a battle rules out that catch, even if you leave it."
        ],
        [
          "Flower pressing",
          "Each time a challenger earns a Badge, I press a flower in my book. Yours is still holding its color."
        ]
      ]
    },
    {
      "key": "gym4",
      "name": "Koga",
      "badge": "Soul",
      "city": "Fuchsia",
      "cap": 31,
      "intro": "I am Koga, Leader of the Fuchsia Gym. A trace of venom can tell you what passed this way.\nA Poison move is deadly to a Grass type. Against Steel, even the finest venom is useless. Choose your target carefully.\nCatch fourteen Poison types. Jin will be watching how you approach them.",
      "road": {
        "title": "On the road to Fuchsia",
        "text": "The Fuchsia Gym is next. Finish your checklist, then tap Next to meet Koga. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Jin. You spotted those Poison types easily enough. Did you notice me?",
          "done": "Sharp eyes! Collect your win in Missions, then inflict a status condition in fifteen separate battles.\nI’ll take the shortcut back and send word to Kai.",
          "retry": "Surprised to see me again? This time you know where to look.",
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
          },
          "fieldSprite": "gym_rocker"
        },
        {
          "kind": "task",
          "title": "A well-timed move",
          "text": "Inflict poison, paralysis, sleep, a burn or a freeze. Each battle counts once.",
          "goal": {
            "type": "status",
            "count": 15,
            "condition": ""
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
          "text": "Kai here. You know how to stop an opponent in its tracks. Can you stop me?",
          "done": "That settles it. Collect your win in Missions. For the Safari Challenge, catch sixteen Pokémon without battling.\nI’ll slip away and report to Koga.",
          "retry": "Another attempt? A patient Trainer can turn the whole battle with one move.",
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
          },
          "fieldSprite": "gym_man"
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
          "text": "You’ve learned when to strike and when to hold back. Now face me.",
          "done": "You saw through my tricks. You have earned the Soul Badge.\nI’ve healed your team. Collect your Soul Badge in Missions.\nI’ll return to Fuchsia by the quiet path. Watch your PokéNav for my next test.",
          "retry": "You’ve seen my tactics. Show me what you learned from them.",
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
      "notes": "",
      "greeting": "The training hall is quiet. You have my attention.",
      "topics": [
        [
          "Training tip",
          "Poison can weaken a wild Pokémon each time it breaks free. Watch its health closely if you want to catch it."
        ],
        [
          "Silent steps",
          "Jin can cross a room without disturbing a single floorboard. I still know when he comes in. The tea ripples."
        ]
      ]
    },
    {
      "key": "gym5",
      "name": "Sabrina",
      "badge": "Marsh",
      "city": "Saffron",
      "cap": 36,
      "intro": "I’m Sabrina, the Saffron Gym Leader. I wondered when we’d meet.\nMy Psychic types can turn a fighter’s strength against it. But a Dark type can stop a Psychic attack without lifting a paw.\nLand sixteen Psychic attacks. By then Lin will be ready for you.",
      "road": {
        "title": "On the road to Saffron",
        "text": "The Saffron Gym is next. Finish your checklist, then tap Next to meet Sabrina. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Lin here. Sabrina knew you’d come. I’d rather find out for myself how this battle ends.",
          "done": "I didn’t see that coming! Collect your win in Missions, then choose a throwing streak or a total to aim for.\nI’ll let Ty know how it went. He hates guessing.",
          "retry": "You know my opening now. What will you do with that knowledge?",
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
          },
          "fieldSprite": "gym_channeler"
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
          "text": "I’m Ty. Pick a spot, hold it in your mind, and throw. Does that focus stay with you in battle?",
          "done": "You held it! Collect this win in Missions. Next, let a Psychic type finish eighteen battles.\nI’ll leave you to practice. Sabrina will be waiting.",
          "retry": "Clear your head. We can start again whenever you like.",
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
          },
          "fieldSprite": "gym_cooltrainer_m"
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
          "text": "You’ve let your Psychic types finish eighteen battles. What do you see at the end of this one?",
          "done": "For a moment I could see two endings. You chose the one that earns the Marsh Badge.\nI’ve healed your team. Collect your Marsh Badge in Missions.\nLin and Ty will want to hear how it ended. I’ll be in touch when there’s another puzzle to solve.",
          "retry": "Last time is only a memory. What happens now is up to you.",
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
      "notes": "",
      "greeting": "I had a feeling you might call.",
      "topics": [
        [
          "Training tip",
          "Aim for the same part of the shrinking circle on each throw. A steady rhythm helps me more than rushing."
        ],
        [
          "Predictions",
          "Ty once asked me to predict his next catch. I didn’t tell him. I wanted to see his face when it happened."
        ]
      ]
    },
    {
      "key": "gym6",
      "name": "Blaine",
      "badge": "Volcano",
      "city": "Cinnabar",
      "cap": 42,
      "intro": "I’m Blaine, Cinnabar’s Gym Leader! Let’s warm up with a question.\nWhat do Grass, Ice, Bug and Steel have in common? My Fire types can turn up the heat on all four!\nLand eighteen Fire attacks in battle. Then it’s Ashby’s turn to put you to the test!",
      "road": {
        "title": "On the road to Cinnabar",
        "text": "The Cinnabar Gym is next. Finish your checklist, then tap Next to meet Blaine. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Ashby here. Blaine gave you the answer to that one, didn’t he? Let’s try a practical exam.",
          "done": "Passed! Collect your win in Missions, then catch twelve unusually small or large Pokémon.\nI’ll go find Sol. He’s probably still measuring footprints.",
          "retry": "The nice thing about a practical exam is you can try again. Ready?",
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
          },
          "fieldSprite": "gym_poke_maniac"
        },
        {
          "kind": "task",
          "title": "Unusual specimens",
          "text": "Study the extremes. Catch extra-small or extra-large Pokémon of any species.",
          "goal": {
            "type": "size",
            "count": 12,
            "condition": "XS or XL"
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
          "text": "Sol here. Small Pokémon can pack a wallop. That’s my theory, anyway. Want to help me test it?",
          "done": "That’s plenty of data! Collect your win in Missions. You’ll need ten correct answers on Blaine’s quiz.\nI’ll take these notes back to the lab.",
          "retry": "Let’s repeat the experiment. Change one thing and see what happens!",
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
          },
          "fieldSprite": "gym_scientist"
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
          "text": "Ten correct answers! For your final exam, you’ll have to beat the examiner.",
          "done": "Full marks! And the prize for a perfect practical exam is the Volcano Badge!\nI’ve healed your team. Collect your Volcano Badge in Missions.\nI’m taking these results back to the lab. You’ll hear from me when I have another experiment!",
          "retry": "Back for a retest? Excellent. I like a curious mind!",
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
            "hp": 1.21,
            "aceStep": 1
          }
        }
      ],
      "notes": "",
      "greeting": "Pencils down! What’s your question?",
      "topics": [
        [
          "Training tip",
          "Here’s a question. Which Pokémon can use a Fire move? Check the moves on your team. You might have more choices than you think."
        ],
        [
          "Quiz night",
          "Sol caught me putting the answers on the backs of my quiz cards. I told him it was a test of his honesty."
        ]
      ]
    },
    {
      "key": "gym7",
      "name": "Giovanni",
      "badge": "Earth",
      "city": "Viridian",
      "cap": 50,
      "intro": "I’m Giovanni of Viridian Gym. Seven Badges have brought you here. Show me the strength of your whole team.\nMy Ground types have little to fear from an Electric attack. But the clever Trainer knows a Ground move can’t reach a Flying type.\nRaise six Pokémon to level 35. Those already trained count, even in storage. Then face Ace.",
      "road": {
        "title": "On the road to Viridian",
        "text": "The Viridian Gym is next. Finish your checklist, then tap Next to meet Giovanni. Check your species objective below before you start catching.",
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
        "notes": "All six goals start fresh. They can be completed in any order."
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
          "text": "Call me Ace. You’ve trained a formidable team. Which one do you trust to finish a battle?",
          "done": "Good choice. Collect your win in Missions, then finish twenty-one battles with Ground moves.\nI’ll report back. Rex will handle your next test.",
          "retry": "You know the stakes. Ready to try a different lead?",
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
          },
          "fieldSprite": "gym_cooltrainer_m"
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
          "text": "Rex. You know how to finish a battle. Let’s see if you can get that far against me.",
          "done": "You’ve proved your point. Collect your win in Missions, then defeat thirty opponents with a lower-level Pokémon landing the last hit.\nI’ll clear the way. Only Giovanni stands between you and the last Badge.",
          "retry": "Make every hit count this time. Shall we begin?",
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
          },
          "fieldSprite": "gym_black_belt"
        },
        {
          "kind": "task",
          "title": "Superior strength",
          "text": "Defeat opponents whose level exceeds that of the Pokémon landing the final blow. Wild and Trainer opponents both count.",
          "goal": {
            "type": "stronger",
            "count": 30,
            "condition": ""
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
          "text": "You’ve beaten stronger opponents. Now show me what you do when the final Badge is within reach.",
          "done": "You’ve earned the Earth Badge. With it, you’ll have all eight Kanto Badges.\nI’ve healed your team. Collect your Earth Badge in Missions.\nMy business here is finished. If I need a Trainer of your caliber, I’ll be in touch.",
          "retry": "You came back. Good. I’d have been disappointed if you hadn’t.",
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
            "hp": 1.16,
            "aceStep": 1
          }
        }
      ],
      "notes": "",
      "greeting": "I have a moment. What do you need?",
      "topics": [
        [
          "Training tip",
          "Check both levels before you choose your finisher. A well-timed attack can give a lower-level teammate the win."
        ],
        [
          "The eighth Badge",
          "The first Badge tells me a Trainer has potential. The eighth tells me what they did with it."
        ]
      ]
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
      "minutes": 5,
      "trigger": "Persistent visitor at the next quiet moment. First conversation opens A Spiral in Stone.",
      "text": "Have a look at this spiral. Can you believe a Pokémon once lived inside it?\nI’m studying the Pokémon that lived here long ago. Would you help me compare a few clues?",
      "enabled": true
    },
    {
      "gym": "gym2",
      "feature": "The Sound of Sleep",
      "sender": "Professor Oak",
      "minutes": 2,
      "trigger": "After the Thunder Badge, Oak offers the study automatically. Snorlax sleeps in the wild from the start. Only the Poké Flute wakes it.",
      "text": "A sleeping Snorlax? They can sleep through almost anything!\nLet’s study how other Pokémon sleep. We might discover a sound that wakes it.",
      "enabled": true
    },
    {
      "gym": "gym3",
      "feature": "Traveling Chef",
      "research": {
        "gym": "gym3",
        "feature": "A Brush with Color",
        "sender": "Professor Oak",
        "minutes": 2,
        "trigger": "Complete Oak’s research to unlock Smeargle’s paint trails.",
        "text": "Hello, [Name]! Congratulations on your Rainbow Badge! I’ve been sent some leaves with streaks of green paint on them. Whoever painted them left tiny paw prints beside the path. Could you help me find our artist? I’ve put my notes in Missions.",
        "enabled": true
      },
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
      "feature": "Fly",
      "sender": "Professor Oak",
      "minutes": 0,
      "trigger": "Earn the Volcano Badge.",
      "text": "Hello, [Name]! Congratulations on your Volcano Badge! Your partner’s ready for a new adventure. If it can use Fly, look for a little cloud drifting by and tap it. Try climbing higher, too. Different Pokémon ride the winds up there! Once every 12 hours, you can use up to a minute of your remaining flight time to visit a spot you’ve flown to.",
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
    "minimum": 2,
    "limit": 3,
    "minutesByOccupiedSlots": [[2, 4], [4, 6], [6, 9]],
    "onePerSender": true,
    "readFirst": true,
    "delete": true,
    "auto": true,
    "avoidRepeats": true,
    "bonusPerCatch": 2,
    "baseBalls": 3,
    "request": "If no sidequest is available for the League checklist, ask a defeated Leader for one after the global two-minute gap. Count a sidequest completed during this leg, even if assigned earlier. When all slots are full, finish or delete a sidequest first.",
    "notes": "No personal cooldown. One scheduled request across all eligible contacts. Active play counts, with delivery on the map. No offline catch-up. Deleting a request gives no rewards and cannot force another roll."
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
          "type": "peaceful",
          "count": 3,
          "condition": "",
          "weight": 1,
          "message": "If I start a battle, my sketch gets all wobbly. Could you try a few quiet catches?",
          "thanks": "Look at those lines! My steadiest page yet."
        },
        {
          "type": "different",
          "count": 2,
          "condition": "Flying",
          "weight": 1,
          "message": "My page on wings needs a comparison. Can you find two different Flying types?",
          "thanks": "Oh! That explains why they turn so differently."
        },
        {
          "type": "field",
          "count": 4,
          "condition": "",
          "weight": 1,
          "message": "I’m drawing hiding places today. Can you check a few different spots for me?",
          "thanks": "I drew a tiny arrow beside every good hiding spot!"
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
          "weight": 1,
          "message": "I keep finding tracks where the rocky trail turns to dirt. Catch three Rock or Ground Pokémon so I can compare your findings with mine.",
          "thanks": "Those tracks make a lot more sense now. I’ll add your notes to our field guide."
        },
        {
          "type": "field",
          "count": 4,
          "condition": "",
          "weight": 1,
          "message": "Leah’s drawing a trail map. Could you check a few different spots for her?",
          "thanks": "Four landmarks! I’ll help Leah fill those in."
        },
        {
          "type": "typedWin",
          "count": 3,
          "condition": "Rock",
          "weight": 1,
          "message": "Cam’s convinced Rock types are only good at defending. Mind showing him how they finish a battle?",
          "thanks": "I wish you could’ve seen his face. He wants to try it himself now!"
        },
        {
          "type": "moveWin",
          "count": 3,
          "condition": "Rock",
          "weight": 1,
          "message": "Let’s practice timing. Hold a Rock move in reserve until it can end the fight.",
          "thanks": "You picked your moment beautifully. I’ll use that drill at the Gym."
        },
        {
          "type": "smash",
          "count": 3,
          "condition": "",
          "weight": 1,
          "message": "Some of the boulders around here split along seams. Break three rocks with Rock Smash and let me know how it goes.",
          "thanks": "That’s the trick. Find the seam and even a small partner can shift a boulder."
        },
        {
          "type": "wild",
          "count": 5,
          "condition": "",
          "weight": 1,
          "message": "Leah wants a training routine she can try close to home. Would you win five wild battles for her?",
          "thanks": "Five wins! That sounds like just the right warm-up for my Gym."
        },
        {
          "type": "size",
          "count": 1,
          "condition": "XL Rock",
          "weight": 1,
          "message": "Our Gym scales barely fit Geodude. Catch an XL or larger Rock Pokémon so I can show Cam just how big they get.",
          "thanks": "That settles it. We’re going to need a bigger scale!"
        },
        {
          "type": "wild",
          "count": 6,
          "condition": "",
          "weight": 0.45,
          "message": "I’m planning a longer practice session for the Gym. Try winning six wild battles and tell me how the team holds up.",
          "thanks": "Six wins! Give everyone a good rest. They’ve earned it."
        },
        {
          "type": "typed",
          "count": 7,
          "condition": "Rock",
          "weight": 0.45,
          "message": "I’m comparing the different ways Rock Pokémon protect themselves. Can you catch seven for my field notes? Repeats help, too.",
          "thanks": "There’s more to a good defense than a hard shell. Thanks for helping me show that."
        },
        {
          "type": "effective",
          "count": 8,
          "condition": "",
          "weight": 0.45,
          "message": "Remember our battle? Even solid rock has weak spots. Land eight super effective hits for my next lesson.",
          "thanks": "You’re reading matchups like a Gym Leader. I’ll put those examples to good use."
        },
        {
          "type": "resist",
          "count": 4,
          "condition": "",
          "weight": 1,
          "message": "Cam keeps thinking defense means having more HP. Take four hits that aren’t very effective and show him what a good matchup can do.",
          "thanks": "That’s the kind of defense I wanted Cam to see. A good matchup saves a lot of Potions."
        },
        {
          "type": "stronger",
          "count": 3,
          "condition": "",
          "weight": 0.7,
          "message": "A level advantage isn’t everything. Defeat three opponents with a lower-level Pokémon landing the last hit each time.",
          "thanks": "Three upsets! I’m keeping that one in the training notebook."
        },
        {
          "type": "dig",
          "count": 3,
          "condition": "",
          "weight": 0.65,
          "message": "The most interesting stones are often under your feet. Use Dig at three patches and tell me how the search goes.",
          "thanks": "Thanks for digging around. I’ll mark those layers in my notebook."
        },
        {
          "type": "useMove",
          "count": 5,
          "condition": "Rock",
          "weight": 0.75,
          "message": "Leah is working on her aim. Can you land five Rock attacks for her to study?",
          "thanks": "Five solid hits! I think Leah’s ready to give it a try."
        },
        {
          "type": "finish",
          "count": 3,
          "condition": "",
          "weight": 0.8,
          "message": "Let’s give your whole team some practice. Win battles with three different Pokémon landing the finishing blows.",
          "thanks": "Three different finishers! That’s the sort of team I like to see at the Gym."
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
      "notes": "",
      "introSeconds": 195,
      "firstRequest": {
        "type": "finish",
        "count": 2,
        "condition": "",
        "message": "Cam thinks you won our Badge with one star Pokémon. I told him you’ve got a team. Can you win two battles with a different Pokémon landing each finishing blow?",
        "thanks": "Two finishers! I’ll show Cam how much steadier a team is when everyone gets a turn."
      }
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
          "type": "different",
          "count": 3,
          "condition": "Water",
          "weight": 1,
          "message": "Finn says all the Water types here look alike. Help me prove him wrong!",
          "thanks": "Three different species! He owes me a lap."
        },
        {
          "type": "feed",
          "count": 6,
          "condition": "",
          "weight": 1,
          "message": "Marina wants to know how close a wild Pokémon will come for a berry. Care to try?",
          "thanks": "You’ve got a steadier hand than I do!"
        },
        {
          "type": "streak",
          "count": 3,
          "condition": "Great or better",
          "weight": 1,
          "message": "Practicing casts on dry land? Try a few throws in rhythm.",
          "thanks": "Three in a row! You’re ready for the pier."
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
          "type": "resist",
          "count": 5,
          "condition": "",
          "weight": 1,
          "message": "Defense drill! Let’s see your team take the edge off incoming attacks.",
          "thanks": "Five resisted hits. You’ve earned a breather."
        },
        {
          "type": "finish",
          "count": 3,
          "condition": "",
          "weight": 1,
          "message": "I need three reliable finishers for my next drill. Show me yours.",
          "thanks": "Three I can count on. Good work!"
        },
        {
          "type": "moveWin",
          "count": 4,
          "condition": "Electric",
          "weight": 1,
          "message": "I’m timing the last spark of each battle. Finish a few with Electric moves.",
          "thanks": "Right on target! I’ll put those times on the board."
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
          "type": "different",
          "count": 3,
          "condition": "Grass",
          "weight": 1,
          "message": "I’m arranging leaves by shape. Would you find a few different Grass types?",
          "thanks": "Three lovely silhouettes. My album is coming along beautifully."
        },
        {
          "type": "peaceful",
          "count": 5,
          "condition": "",
          "weight": 1,
          "message": "The garden is full of shy visitors. Let’s give them a quiet welcome.",
          "thanks": "They came right up to you. What a lovely sight!"
        },
        {
          "type": "feed",
          "count": 8,
          "condition": "",
          "weight": 1,
          "message": "Can you share a few berries? I’m keeping notes on our visitors’ favorite snacks.",
          "thanks": "That gives me an idea for the next planting."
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
          "type": "different",
          "count": 3,
          "condition": "Poison",
          "weight": 1,
          "message": "I’m preparing a lesson on recognizing venomous species. I need three examples.",
          "thanks": "Three different warning signs. My students will study them closely."
        },
        {
          "type": "streak",
          "count": 4,
          "condition": "Nice or better",
          "weight": 1,
          "message": "My students train by repeating one precise movement. Try it with Poké Balls.",
          "thanks": "A steady hand. You’ve mastered the drill."
        },
        {
          "type": "typedWin",
          "count": 3,
          "condition": "Poison",
          "weight": 1,
          "message": "Let a Poison type take the final turn. Show my trainees what it can do.",
          "thanks": "Decisive work. I’ll tell Jin how you did it."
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
          "count": 2,
          "condition": "Excellent",
          "weight": 1,
          "message": "I keep seeing two perfect throws. Can you make it happen?",
          "thanks": "Just as I pictured it. Two in a row."
        },
        {
          "type": "peaceful",
          "count": 6,
          "condition": "",
          "weight": 1,
          "message": "Try to anticipate when a wild Pokémon will hold still. Leave your team at rest.",
          "thanks": "You found the moment each time."
        },
        {
          "type": "moveWin",
          "count": 4,
          "condition": "Psychic",
          "weight": 1,
          "message": "Ty is studying the last move of a battle. Can you end a few with a Psychic attack?",
          "thanks": "He saw the pattern before I did. Thank you."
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
          "type": "moveWin",
          "count": 3,
          "condition": "Fire",
          "weight": 1,
          "message": "A little field experiment! What if the final hit is always a Fire move?",
          "thanks": "Splendid! I’ll put your results up on the board."
        },
        {
          "type": "stronger",
          "count": 4,
          "condition": "",
          "weight": 1,
          "message": "Can a lower-level Pokémon win? I’d like a few demonstrations for the class.",
          "thanks": "My students are going to love these results!"
        },
        {
          "type": "streak",
          "count": 3,
          "condition": "Great or better",
          "weight": 1,
          "message": "One good throw might be luck. Can you repeat it?",
          "thanks": "Three in a row! I’d call that skill."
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
          "type": "stronger",
          "count": 6,
          "condition": "",
          "weight": 1,
          "message": "I’m looking for a Trainer who can overcome a level disadvantage. Interested?",
          "thanks": "Six upsets. I chose well."
        },
        {
          "type": "different",
          "count": 3,
          "condition": "Ground",
          "weight": 1,
          "message": "I need a survey of the local Ground types. Find me three distinct species.",
          "thanks": "A useful report. Your payment is ready."
        },
        {
          "type": "resist",
          "count": 6,
          "condition": "",
          "weight": 1,
          "message": "Every wasted attack costs your opponent a turn. Show me how you use resistances.",
          "thanks": "You made them waste their strength. Efficient."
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
    },
    {
      "id": "swimmer",
      "name": "Swimmer",
      "gate": "Contact after a victory and one Badge",
      "message": "I’ve got time before my next lap. Want to help with my water survey?",
      "thanks": "I’ll take those notes down to the pool!",
      "enabled": true,
      "tasks": [
        {
          "type": "different",
          "count": 2,
          "condition": "Water",
          "weight": 1
        },
        {
          "type": "hook",
          "count": 4,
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
          "type": "species",
          "count": 2,
          "condition": "Magikarp, Goldeen, Tentacool",
          "weight": 1
        }
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 4,
          "chance": 52
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 27
        },
        {
          "item": "net_ball",
          "qty": 1,
          "chance": 18
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ]
    },
    {
      "id": "hiker",
      "name": "Hiker",
      "gate": "Contact after a victory and one Badge",
      "message": "I’m putting together a trail guide. Can you check a few things along the way?",
      "thanks": "I’ll pencil that in before I set off again!",
      "enabled": true,
      "tasks": [
        {
          "type": "field",
          "count": 5,
          "condition": "",
          "weight": 1
        },
        {
          "type": "smash",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "typed",
          "count": 3,
          "condition": "Rock or Ground",
          "weight": 1
        },
        {
          "type": "dig",
          "count": 2,
          "condition": "",
          "weight": 1
        }
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 4,
          "chance": 52
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 27
        },
        {
          "item": "heavy_ball",
          "qty": 1,
          "chance": 18
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ]
    },
    {
      "id": "breeder",
      "name": "Pokémon Breeder",
      "gate": "Contact after a victory and one Badge",
      "message": "I’m helping a young Trainer learn to handle Pokémon gently. Could you set an example?",
      "thanks": "That’s just what I wanted them to see. Thank you!",
      "enabled": true,
      "tasks": [
        {
          "type": "feed",
          "count": 5,
          "condition": "",
          "weight": 1
        },
        {
          "type": "peaceful",
          "count": 4,
          "condition": "",
          "weight": 1
        },
        {
          "type": "level",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "finish",
          "count": 2,
          "condition": "",
          "weight": 1
        }
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 4,
          "chance": 52
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 27
        },
        {
          "item": "pinap_berry",
          "qty": 1,
          "chance": 18
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ]
    },
    {
      "id": "bird_keeper",
      "name": "Bird Keeper",
      "gate": "Contact after a victory and one Badge",
      "message": "My flock is taking a break. I’ve got a few gaps in my field notes. Can you help?",
      "thanks": "I’ll whistle the good news to the flock!",
      "enabled": true,
      "tasks": [
        {
          "type": "different",
          "count": 3,
          "condition": "Flying",
          "weight": 1
        },
        {
          "type": "typed",
          "count": 4,
          "condition": "Flying",
          "weight": 1
        },
        {
          "type": "species",
          "count": 2,
          "condition": "Pidgey, Spearow, Taillow, Hoothoot",
          "weight": 1
        },
        {
          "type": "streak",
          "count": 3,
          "condition": "Nice or better",
          "weight": 1
        }
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 4,
          "chance": 52
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 27
        },
        {
          "item": "great_ball",
          "qty": 1,
          "chance": 18
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ]
    },
    {
      "id": "ace_trainer",
      "name": "Ace Trainer",
      "gate": "Contact after a victory and one Badge",
      "message": "I’m testing a new practice routine. Will you run one drill for me?",
      "thanks": "I’m keeping that drill. Race you to the next one!",
      "enabled": true,
      "tasks": [
        {
          "type": "stronger",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "effective",
          "count": 6,
          "condition": "",
          "weight": 1
        },
        {
          "type": "finish",
          "count": 3,
          "condition": "",
          "weight": 1
        },
        {
          "type": "streak",
          "count": 3,
          "condition": "Great or better",
          "weight": 1
        }
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {
          "item": "poke_ball",
          "qty": 4,
          "chance": 52
        },
        {
          "item": "potion",
          "qty": 2,
          "chance": 27
        },
        {
          "item": "revive",
          "qty": 1,
          "chance": 18
        },
        {
          "item": "super_potion",
          "qty": 1,
          "chance": 3
        }
      ]
    },
    {
      "id": "fisherman",
      "name": "Fisherman",
      "gate": "Contact after a victory and one Badge",
      "message": "Hello again! I’m keeping a fishing log. Could you help me with the next page?",
      "thanks": "That’s another page filled! Here’s a little something for your next outing.",
      "enabled": true,
      "tasks": [
        {"type":"hook","count":4,"condition":"","weight":3},
        {"type":"great","count":3,"condition":"","weight":2},
        {"type":"different","count":3,"condition":"Water","weight":2}
      ],
      "cashMin": 150,
      "cashMax": 320,
      "rewards": [
        {"item":"fishing_lure","qty":6,"chance":60},
        {"item":"poke_ball","qty":4,"chance":30},
        {"item":"great_ball","qty":2,"chance":10}
      ]
    }
  ],
  "finish": "Eight Badges! Your name is on the Kanto League register, [Name]. Every Gym Leader in Kanto has recognized your team."
};
// Each approach starts at zero. Distance runs in parallel with the other tasks.
{
  const {start,gyms}=window.PokeEco.Kanto;
  start.goals=[start.goal];
  [1,3,5,7,9,11,13,15].forEach((km,index)=>{
    const leg=index?gyms[index].road:start;
    leg.goals.push({type:'walk',count:km*1000});
  });
}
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

// Give each travelling contact a second kind of field assignment.
for(const [role,type,count,condition,message,thanks] of [
  ['bug_catcher','feed',5,'','Hello! I’m sketching how wild Pokémon eat. Could you share five berries with them and watch what they do?','The tiny bite marks were my favorite part. Thank you!'],
  ['fisherman','excellentCast',3,'','Hello, Trainer! Want to try my casting drill? Land three Excellent casts. Take as many tries as you like.','Three clean casts! I’d trust you to fish right beside my line.'],
  ['swimmer','typed',4,'Water','Hi! A few new faces have turned up at my swimming spot. Could you catch four Water types for my survey?','Thank you! I’ll keep an eye out for them on my next swim.'],
  ['hiker','different',4,'Rock','Hello from the trail! Could you catch four different Rock species? I want to compare your field notes with mine.','Four different species already! I’ll add your notes to my trail guide.'],
  ['breeder','different',5,'Normal','Hello! I’m putting together a guide to caring for different Pokémon. Could you catch five different Normal species for me to study?','What a lovely group! Each one will need a different kind of care.'],
  ['bird_keeper','peaceful',4,'','Hi there! A sudden battle can scatter a whole flock. Could you try catching four Pokémon without battling them?','You have a wonderfully quiet approach. Thank you for showing me!'],
  ['ace_trainer','wild',5,'','Ready for a little training? Win five wild battles and I’ll send you something for your team.','Five wins! That’s enough training for today. Give your team a rest.']
]){
  const pool=window.PokeEco.Kanto.pools.find(p=>p.id===role);
  pool.tasks.push({type,count,condition,weight:1,message,thanks});
}
