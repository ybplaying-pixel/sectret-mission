-- Secret Mission: starter mission pool (plain SQL, safe to paste in the Supabase SQL editor).
-- Content is data: add or edit missions in the admin screen, not in code. XP: easy 50, medium 100, hard 150.

insert into public.missions (title, description, difficulty, category, mission_type, xp_reward, is_quick) values
  ('The Echo', 'Get two different people to repeat a sentence you said, word for word, within the same hour.', 'medium', 'conversation', 'solo', 100, false),
  ('Fake Expert', 'Convince at least one person that you have a surprisingly detailed hobby you do not actually have. They must ask you a follow-up question.', 'hard', 'deception', 'solo', 150, false),
  ('Seat Swap', 'Get someone to swap seats with you without you asking them directly.', 'medium', 'social', 'solo', 100, false),
  ('The Toastmaster', 'Get the whole group to raise their glasses at the same time, without you being the one who proposes the toast.', 'hard', 'group', 'solo', 150, false),
  ('Secret Handshake', 'Teach someone a handshake you "invented" and get them to use it with a third person.', 'hard', 'creative', 'solo', 150, false),
  ('Word Smuggler', 'Use the words "pineapple", "submarine" and "velvet" in normal conversation, without anyone commenting on it.', 'medium', 'conversation', 'solo', 100, false),
  ('The Compliment Chain', 'Get three different people to give you a compliment.', 'medium', 'social', 'solo', 100, false),
  ('Phone Free', 'Get someone to put their phone away because of something you said or did.', 'medium', 'social', 'solo', 100, false),
  ('The Weather Report', 'Steer a conversation towards the weather and get at least two other people to give their opinion on it.', 'easy', 'conversation', 'solo', 50, false),
  ('Nickname Factory', 'Give someone a new nickname and get another person to use it.', 'hard', 'humor', 'solo', 150, false),
  ('Copycat', 'Mirror one person''s posture for five minutes without them noticing.', 'easy', 'physical', 'solo', 50, false),
  ('The Fan Club', 'Get someone to say out loud that you are their favourite person here.', 'hard', 'social', 'solo', 150, false),
  ('Hidden Talent', 'Get someone to ask you to show them a talent of yours, then show it.', 'medium', 'creative', 'solo', 100, false),
  ('Snack Courier', 'Get someone to bring you a snack or drink without you asking for it directly.', 'medium', 'deception', 'solo', 100, false),
  ('The Debate Starter', 'Start a friendly debate between two other people about something trivial, and stay out of it for at least two minutes.', 'medium', 'group', 'solo', 100, false),
  ('Fake Memory', 'Mention a "shared memory" with someone that never happened, and get them to play along or "remember" it.', 'hard', 'deception', 'solo', 150, false),
  ('Slow Clap', 'Get at least two people to applaud something. You may start the applause, but others must join.', 'medium', 'group', 'solo', 100, false),
  ('The Interviewer', 'Ask one person five questions in a row without them noticing it is turning into an interview.', 'easy', 'conversation', 'solo', 50, false),
  ('Movie Pitch', 'Pitch a terrible film idea and get someone to suggest who should star in it.', 'medium', 'creative', 'solo', 100, false),
  ('Musical Chairs', 'Sit in three different spots within ten minutes without anyone asking why.', 'easy', 'physical', 'solo', 50, false),
  ('The Rhymer', 'Get someone to finish a rhyme you started.', 'medium', 'humor', 'solo', 100, false),
  ('Accent Moment', 'Tell a short story in an accent and get someone to imitate the accent back.', 'medium', 'humor', 'solo', 100, false),
  ('Secret Favourite', 'Find out everyone''s favourite food without making it obvious you are collecting answers.', 'medium', 'conversation', 'solo', 100, false),
  ('The Wink', 'Make eye contact and wink at three different people without anyone calling you out on it.', 'easy', 'physical', 'solo', 50, false),
  ('Quote Master', 'Get someone to quote a movie line in conversation.', 'medium', 'conversation', 'solo', 100, false),
  ('The Hug Collector', 'Get two people to hug you (they must initiate or happily agree).', 'medium', 'social', 'solo', 100, false),
  ('Rumour Mill', 'Start a harmless, obviously silly rumour about yourself and hear it repeated back by someone else.', 'hard', 'deception', 'solo', 150, false),
  ('Group Photo', 'Get the group to take a photo together without you suggesting it outright.', 'hard', 'group', 'solo', 150, false),
  ('Story Time', 'Get someone to tell an embarrassing childhood story.', 'medium', 'conversation', 'solo', 100, false),
  ('The Bet', 'Make a harmless bet with someone and win it.', 'medium', 'social', 'solo', 100, false),
  ('Air Instrument', 'Get someone to play air guitar or air drums with you.', 'medium', 'humor', 'solo', 100, false),
  ('Dance Break', 'Get at least one other person to dance with you, even briefly.', 'medium', 'physical', 'solo', 100, false),
  ('Tour Guide', 'Give someone an unrequested "tour" of the room, including at least three made-up facts.', 'medium', 'humor', 'solo', 100, false),
  ('Opposite Day', 'Disagree with the next three opinions you hear, politely and convincingly.', 'easy', 'deception', 'solo', 50, false),
  ('Name Drop', 'Say every player''s name at least once in the next fifteen minutes.', 'easy', 'conversation', 'solo', 50, false),
  ('High Five Streak', 'Get five high fives from at least three different people.', 'easy', 'physical', 'solo', 50, false),
  ('The Poet', 'Recite a four-line poem you wrote about someone in the room and get them to react.', 'hard', 'creative', 'solo', 150, false),
  ('Glass Half Full', 'Refill three people''s drinks without making a show of it.', 'easy', 'social', 'solo', 50, false),
  ('The Pause', 'Stop mid-sentence and get someone to finish your sentence for you, twice.', 'medium', 'conversation', 'solo', 100, false),
  ('The Lookalike', 'Convince someone that they look like a specific celebrity.', 'medium', 'humor', 'solo', 100, false),
  ('Teach Me', 'Get someone to teach you something (a word in another language, a trick, a recipe).', 'easy', 'social', 'solo', 50, false),
  ('Undercover Waiter', 'Take a "drinks order" from at least three people and deliver it.', 'medium', 'group', 'solo', 100, false),
  ('Mystery Object', 'Hide a small object in plain sight and get someone to ask about it.', 'hard', 'creative', 'solo', 150, false),
  ('The Laugh Track', 'Make the whole group laugh at the same time.', 'hard', 'humor', 'solo', 150, false),
  ('Lucky Number', 'Get three different people to tell you their lucky number.', 'easy', 'conversation', 'solo', 50, false),
  ('The Switch', 'Swap an item of clothing or accessory with someone for at least ten minutes.', 'hard', 'physical', 'solo', 150, false),
  ('Unanimous', 'Get everyone to agree on one thing out loud (where to eat next time, best film ever, ...).', 'hard', 'group', 'solo', 150, false),
  ('Personal Hype', 'Hype someone up so much that they visibly blush or laugh.', 'easy', 'social', 'solo', 50, false),
  ('The Riddle', 'Ask a riddle and get someone to solve it (or give up).', 'easy', 'creative', 'solo', 50, false),
  ('Plot Twist', 'Tell a story that sounds true and end it with an obvious, absurd twist. Someone must believe the first part.', 'hard', 'deception', 'solo', 150, false),
  ('Volume Control', 'Get the group to whisper for at least thirty seconds.', 'hard', 'group', 'solo', 150, false),
  ('The Thumb War', 'Challenge someone to a thumb war and play it.', 'easy', 'physical', 'solo', 50, false),
  ('Theme Song', 'Get someone to hum or sing a theme song from a TV show.', 'medium', 'humor', 'solo', 100, false),
  ('Three Truths', 'Get someone to share three facts about themselves you did not know.', 'easy', 'conversation', 'solo', 50, false),
  ('Cheers!', 'Get someone else to say "cheers" (or "proost").', 'easy', 'social', 'solo', 50, true),
  ('Phone Check', 'Get another player to pick up their phone.', 'easy', 'social', 'solo', 50, true),
  ('Holiday Talk', 'Steer the conversation to holidays and keep it there for at least a minute.', 'easy', 'conversation', 'solo', 50, true),
  ('Compliment Me', 'Get someone to give you a compliment.', 'easy', 'social', 'solo', 50, true),
  ('Stand Up', 'Get another player to stand up.', 'easy', 'physical', 'solo', 50, true),
  ('Say My Name', 'Get someone to say your name twice.', 'easy', 'conversation', 'solo', 50, true),
  ('Agree With Me', 'Get two players to agree with something you said, out loud.', 'easy', 'group', 'solo', 50, true),
  ('The Question', 'Get someone to ask you "why?"', 'easy', 'conversation', 'solo', 50, true),
  ('Laugh Out Loud', 'Make another player laugh out loud.', 'easy', 'humor', 'solo', 50, true),
  ('Touch the Face', 'Get someone to touch their own face.', 'easy', 'physical', 'solo', 50, true),
  ('Food Talk', 'Get someone to name their favourite dish.', 'easy', 'conversation', 'solo', 50, true),
  ('Number Please', 'Get someone to say a number higher than 100.', 'easy', 'conversation', 'solo', 50, true),
  ('Drink Up', 'Get another player to take a sip at the same moment as you.', 'easy', 'group', 'solo', 50, true),
  ('Hands Up', 'Get someone to raise a hand.', 'easy', 'physical', 'solo', 50, true),
  ('Name an Animal', 'Get someone to say the name of an animal.', 'easy', 'conversation', 'solo', 50, true),
  ('Hidden Word', 'Use the word "spaghetti" three times without anyone reacting to it.', 'hard', 'deception', 'solo', 150, true),
  ('Seat Thief', 'End the round in someone else''s seat.', 'hard', 'physical', 'solo', 150, true),
  ('Sing Along', 'Get someone to sing at least one line of a song.', 'hard', 'humor', 'solo', 150, true),
  ('The Fake Fact', 'Make someone believe a fake fact you invented.', 'hard', 'deception', 'solo', 150, true),
  ('Copy That', 'Get a player to copy a gesture you make, three times.', 'hard', 'physical', 'solo', 150, true),
  ('Story Swap', 'Get someone to tell a story that starts with "One time...".', 'medium', 'conversation', 'solo', 100, true),
  ('Bad Joke', 'Tell a terrible joke and get at least one groan.', 'medium', 'humor', 'solo', 100, true),
  ('The Debate', 'Get two other players to disagree about something.', 'medium', 'group', 'solo', 100, true),
  ('Spell It', 'Get someone to spell a word out loud.', 'hard', 'conversation', 'solo', 150, true),
  ('Accent Swap', 'Get another player to speak in an accent.', 'hard', 'humor', 'solo', 150, true),
  ('Table Drum', 'Get someone to drum on the table with you.', 'medium', 'physical', 'solo', 100, true),
  ('The Whisper', 'Get someone to whisper something to you.', 'medium', 'social', 'solo', 100, true),
  ('Opinion Flip', 'Get someone to change their opinion about something during the round.', 'hard', 'deception', 'solo', 150, true),
  ('Guess Who', 'Get someone to do an impression of a famous person.', 'hard', 'humor', 'solo', 150, true),
  ('High Five', 'Get two players to high-five each other.', 'medium', 'group', 'solo', 100, true);

-- Duo missions: partners never know they are linked until Wrapped.
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('Word Planter', 'Get someone to say the word "lighthouse" in conversation.', 'medium', 'conversation', 'duo', 100) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('Lighthouse Keeper', 'Say the word "lighthouse" at least three times tonight, naturally.', 'medium', 'conversation', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'The Lighthouse', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Matchmaker', 'Get another player to give you a high five.', 'medium', 'social', 'duo', 100) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('Generous Hands', 'Give at least four high fives tonight, to at least three people.', 'medium', 'physical', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'High Five Highway', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Storyteller', 'Get someone to tell you about their most memorable trip.', 'medium', 'conversation', 'duo', 100) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Travel Agent', 'Tell at least two people about a trip you have taken, in detail.', 'medium', 'conversation', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Wanderlust', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Collector', 'Get someone to hand you a random object for no reason.', 'hard', 'deception', 'duo', 150) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Giver', 'Hand three different people a random object "for safekeeping".', 'medium', 'creative', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Pass the Parcel', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Choir', 'Get someone to sing a line of a song with you.', 'hard', 'humor', 'duo', 150) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Hummer', 'Hum a recognisable song out loud at least three times tonight.', 'medium', 'humor', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Duet', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Photographer', 'Get someone to take a photo of you.', 'medium', 'social', 'duo', 100) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('Camera Happy', 'Offer to take photos of at least three people tonight.', 'easy', 'social', 'duo', 50) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Say Cheese', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Pollster', 'Get someone to ask the group a "would you rather" question.', 'hard', 'group', 'duo', 150) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('Question Master', 'Ask the group two "would you rather" questions tonight.', 'medium', 'group', 'duo', 100) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Would You Rather', a.id, b.id from a, b;
with a as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Fan', 'Get someone to recommend a series to you.', 'easy', 'conversation', 'duo', 50) returning id),
     b as (insert into public.missions (title, description, difficulty, category, mission_type, xp_reward) values ('The Critic', 'Recommend a series to at least three people tonight.', 'easy', 'conversation', 'duo', 50) returning id)
insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) select 'Binge Watch', a.id, b.id from a, b;

update public.missions set completion_criteria = 'Someone asks a genuine follow-up question about the fake hobby.'
 where title = 'Fake Expert';
