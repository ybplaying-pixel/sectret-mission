-- Secret Mission: starter mission pool.
-- Content is data: add or edit missions in the admin screen, not in code.
-- XP: easy 50, medium 100, hard 150.

-- helper used only by this seed
create or replace function pg_temp.m(
  p_title text, p_desc text, p_diff public.mission_difficulty, p_cat public.mission_category,
  p_quick boolean default false, p_criteria text default null, p_type public.mission_type default 'solo'
) returns uuid language sql as $$
  insert into public.missions (title, description, difficulty, category, mission_type, xp_reward, is_quick, completion_criteria)
  values (p_title, p_desc, p_diff, p_cat, p_type,
          case p_diff when 'easy' then 50 when 'medium' then 100 else 150 end, p_quick, p_criteria)
  returning id
$$;

-- ---------------------------------------------------------------------------
-- Party missions (solo)
-- ---------------------------------------------------------------------------
select pg_temp.m('The Echo', 'Get two different people to repeat a sentence you said, word for word, within the same hour.', 'medium', 'conversation');
select pg_temp.m('Fake Expert', 'Convince at least one person that you have a surprisingly detailed hobby you do not actually have. They must ask you a follow-up question.', 'hard', 'deception', false, 'Someone asks a genuine follow-up question about the fake hobby.');
select pg_temp.m('Seat Swap', 'Get someone to swap seats with you without you asking them directly.', 'medium', 'social');
select pg_temp.m('The Toastmaster', 'Get the whole group to raise their glasses at the same time, without you being the one who proposes the toast.', 'hard', 'group');
select pg_temp.m('Secret Handshake', 'Teach someone a handshake you "invented" and get them to use it with a third person.', 'hard', 'creative');
select pg_temp.m('Word Smuggler', 'Use the words "pineapple", "submarine" and "velvet" in normal conversation, without anyone commenting on it.', 'medium', 'conversation');
select pg_temp.m('The Compliment Chain', 'Get three different people to give you a compliment.', 'medium', 'social');
select pg_temp.m('Phone Free', 'Get someone to put their phone away because of something you said or did.', 'medium', 'social');
select pg_temp.m('The Weather Report', 'Steer a conversation towards the weather and get at least two other people to give their opinion on it.', 'easy', 'conversation');
select pg_temp.m('Nickname Factory', 'Give someone a new nickname and get another person to use it.', 'hard', 'humor');
select pg_temp.m('Copycat', 'Mirror one person''s posture for five minutes without them noticing.', 'easy', 'physical');
select pg_temp.m('The Fan Club', 'Get someone to say out loud that you are their favourite person here.', 'hard', 'social');
select pg_temp.m('Hidden Talent', 'Get someone to ask you to show them a talent of yours, then show it.', 'medium', 'creative');
select pg_temp.m('Snack Courier', 'Get someone to bring you a snack or drink without you asking for it directly.', 'medium', 'deception');
select pg_temp.m('The Debate Starter', 'Start a friendly debate between two other people about something trivial, and stay out of it for at least two minutes.', 'medium', 'group');
select pg_temp.m('Fake Memory', 'Mention a "shared memory" with someone that never happened, and get them to play along or "remember" it.', 'hard', 'deception');
select pg_temp.m('Slow Clap', 'Get at least two people to applaud something. You may start the applause, but others must join.', 'medium', 'group');
select pg_temp.m('The Interviewer', 'Ask one person five questions in a row without them noticing it is turning into an interview.', 'easy', 'conversation');
select pg_temp.m('Movie Pitch', 'Pitch a terrible film idea and get someone to suggest who should star in it.', 'medium', 'creative');
select pg_temp.m('Musical Chairs', 'Sit in three different spots within ten minutes without anyone asking why.', 'easy', 'physical');
select pg_temp.m('The Rhymer', 'Get someone to finish a rhyme you started.', 'medium', 'humor');
select pg_temp.m('Accent Moment', 'Tell a short story in an accent and get someone to imitate the accent back.', 'medium', 'humor');
select pg_temp.m('Secret Favourite', 'Find out everyone''s favourite food without making it obvious you are collecting answers.', 'medium', 'conversation');
select pg_temp.m('The Wink', 'Make eye contact and wink at three different people without anyone calling you out on it.', 'easy', 'physical');
select pg_temp.m('Quote Master', 'Get someone to quote a movie line in conversation.', 'medium', 'conversation');
select pg_temp.m('The Hug Collector', 'Get two people to hug you (they must initiate or happily agree).', 'medium', 'social');
select pg_temp.m('Rumour Mill', 'Start a harmless, obviously silly rumour about yourself and hear it repeated back by someone else.', 'hard', 'deception');
select pg_temp.m('Group Photo', 'Get the group to take a photo together without you suggesting it outright.', 'hard', 'group');
select pg_temp.m('Story Time', 'Get someone to tell an embarrassing childhood story.', 'medium', 'conversation');
select pg_temp.m('The Bet', 'Make a harmless bet with someone and win it.', 'medium', 'social');
select pg_temp.m('Air Instrument', 'Get someone to play air guitar or air drums with you.', 'medium', 'humor');
select pg_temp.m('Dance Break', 'Get at least one other person to dance with you, even briefly.', 'medium', 'physical');
select pg_temp.m('Tour Guide', 'Give someone an unrequested "tour" of the room, including at least three made-up facts.', 'medium', 'humor');
select pg_temp.m('Opposite Day', 'Disagree with the next three opinions you hear, politely and convincingly.', 'easy', 'deception');
select pg_temp.m('Name Drop', 'Say every player''s name at least once in the next fifteen minutes.', 'easy', 'conversation');
select pg_temp.m('High Five Streak', 'Get five high fives from at least three different people.', 'easy', 'physical');
select pg_temp.m('The Poet', 'Recite a four-line poem you wrote about someone in the room and get them to react.', 'hard', 'creative');
select pg_temp.m('Glass Half Full', 'Refill three people''s drinks without making a show of it.', 'easy', 'social');
select pg_temp.m('The Pause', 'Stop mid-sentence and get someone to finish your sentence for you, twice.', 'medium', 'conversation');
select pg_temp.m('The Lookalike', 'Convince someone that they look like a specific celebrity.', 'medium', 'humor');
select pg_temp.m('Teach Me', 'Get someone to teach you something (a word in another language, a trick, a recipe).', 'easy', 'social');
select pg_temp.m('Undercover Waiter', 'Take a "drinks order" from at least three people and deliver it.', 'medium', 'group');
select pg_temp.m('Mystery Object', 'Hide a small object in plain sight and get someone to ask about it.', 'hard', 'creative');
select pg_temp.m('The Laugh Track', 'Make the whole group laugh at the same time.', 'hard', 'humor');
select pg_temp.m('Lucky Number', 'Get three different people to tell you their lucky number.', 'easy', 'conversation');
select pg_temp.m('The Switch', 'Swap an item of clothing or accessory with someone for at least ten minutes.', 'hard', 'physical');
select pg_temp.m('Unanimous', 'Get everyone to agree on one thing out loud (where to eat next time, best film ever, ...).', 'hard', 'group');
select pg_temp.m('Personal Hype', 'Hype someone up so much that they visibly blush or laugh.', 'easy', 'social');
select pg_temp.m('The Riddle', 'Ask a riddle and get someone to solve it (or give up).', 'easy', 'creative');
select pg_temp.m('Plot Twist', 'Tell a story that sounds true and end it with an obvious, absurd twist. Someone must believe the first part.', 'hard', 'deception');
select pg_temp.m('Volume Control', 'Get the group to whisper for at least thirty seconds.', 'hard', 'group');
select pg_temp.m('The Thumb War', 'Challenge someone to a thumb war and play it.', 'easy', 'physical');
select pg_temp.m('Theme Song', 'Get someone to hum or sing a theme song from a TV show.', 'medium', 'humor');
select pg_temp.m('Three Truths', 'Get someone to share three facts about themselves you did not know.', 'easy', 'conversation');

-- ---------------------------------------------------------------------------
-- Quick-round missions (short, for small groups; also usable in party games)
-- ---------------------------------------------------------------------------
select pg_temp.m('Cheers!', 'Get someone else to say "cheers" (or "proost").', 'easy', 'social', true);
select pg_temp.m('Phone Check', 'Get another player to pick up their phone.', 'easy', 'social', true);
select pg_temp.m('Holiday Talk', 'Steer the conversation to holidays and keep it there for at least a minute.', 'easy', 'conversation', true);
select pg_temp.m('Compliment Me', 'Get someone to give you a compliment.', 'easy', 'social', true);
select pg_temp.m('Stand Up', 'Get another player to stand up.', 'easy', 'physical', true);
select pg_temp.m('Say My Name', 'Get someone to say your name twice.', 'easy', 'conversation', true);
select pg_temp.m('Agree With Me', 'Get two players to agree with something you said, out loud.', 'easy', 'group', true);
select pg_temp.m('The Question', 'Get someone to ask you "why?"', 'easy', 'conversation', true);
select pg_temp.m('Laugh Out Loud', 'Make another player laugh out loud.', 'easy', 'humor', true);
select pg_temp.m('Touch the Face', 'Get someone to touch their own face.', 'easy', 'physical', true);
select pg_temp.m('Food Talk', 'Get someone to name their favourite dish.', 'easy', 'conversation', true);
select pg_temp.m('Number Please', 'Get someone to say a number higher than 100.', 'easy', 'conversation', true);
select pg_temp.m('Drink Up', 'Get another player to take a sip at the same moment as you.', 'easy', 'group', true);
select pg_temp.m('Hands Up', 'Get someone to raise a hand.', 'easy', 'physical', true);
select pg_temp.m('Name an Animal', 'Get someone to say the name of an animal.', 'easy', 'conversation', true);

select pg_temp.m('Hidden Word', 'Use the word "spaghetti" three times without anyone reacting to it.', 'hard', 'deception', true);
select pg_temp.m('Seat Thief', 'End the round in someone else''s seat.', 'hard', 'physical', true);
select pg_temp.m('Sing Along', 'Get someone to sing at least one line of a song.', 'hard', 'humor', true);
select pg_temp.m('The Fake Fact', 'Make someone believe a fake fact you invented.', 'hard', 'deception', true);
select pg_temp.m('Copy That', 'Get a player to copy a gesture you make, three times.', 'hard', 'physical', true);
select pg_temp.m('Story Swap', 'Get someone to tell a story that starts with "One time...".', 'medium', 'conversation', true);
select pg_temp.m('Bad Joke', 'Tell a terrible joke and get at least one groan.', 'medium', 'humor', true);
select pg_temp.m('The Debate', 'Get two other players to disagree about something.', 'medium', 'group', true);
select pg_temp.m('Spell It', 'Get someone to spell a word out loud.', 'hard', 'conversation', true);
select pg_temp.m('Accent Swap', 'Get another player to speak in an accent.', 'hard', 'humor', true);
select pg_temp.m('Table Drum', 'Get someone to drum on the table with you.', 'medium', 'physical', true);
select pg_temp.m('The Whisper', 'Get someone to whisper something to you.', 'medium', 'social', true);
select pg_temp.m('Opinion Flip', 'Get someone to change their opinion about something during the round.', 'hard', 'deception', true);
select pg_temp.m('Guess Who', 'Get someone to do an impression of a famous person.', 'hard', 'humor', true);
select pg_temp.m('High Five', 'Get two players to high-five each other.', 'medium', 'group', true);

-- ---------------------------------------------------------------------------
-- Duo missions (partners never know they are linked until Wrapped)
-- ---------------------------------------------------------------------------
do $$
declare a uuid; b uuid;
begin
  a := pg_temp.m('Word Planter', 'Get someone to say the word "lighthouse" in conversation.', 'medium', 'conversation', false, null, 'duo');
  b := pg_temp.m('Lighthouse Keeper', 'Say the word "lighthouse" at least three times tonight, naturally.', 'medium', 'conversation', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('The Lighthouse', a, b);

  a := pg_temp.m('The Matchmaker', 'Get another player to give you a high five.', 'medium', 'social', false, null, 'duo');
  b := pg_temp.m('Generous Hands', 'Give at least four high fives tonight, to at least three people.', 'medium', 'physical', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('High Five Highway', a, b);

  a := pg_temp.m('The Storyteller', 'Get someone to tell you about their most memorable trip.', 'medium', 'conversation', false, null, 'duo');
  b := pg_temp.m('The Travel Agent', 'Tell at least two people about a trip you have taken, in detail.', 'medium', 'conversation', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Wanderlust', a, b);

  a := pg_temp.m('The Collector', 'Get someone to hand you a random object for no reason.', 'hard', 'deception', false, null, 'duo');
  b := pg_temp.m('The Giver', 'Hand three different people a random object "for safekeeping".', 'medium', 'creative', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Pass the Parcel', a, b);

  a := pg_temp.m('The Choir', 'Get someone to sing a line of a song with you.', 'hard', 'humor', false, null, 'duo');
  b := pg_temp.m('The Hummer', 'Hum a recognisable song out loud at least three times tonight.', 'medium', 'humor', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Duet', a, b);

  a := pg_temp.m('The Photographer', 'Get someone to take a photo of you.', 'medium', 'social', false, null, 'duo');
  b := pg_temp.m('Camera Happy', 'Offer to take photos of at least three people tonight.', 'easy', 'social', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Say Cheese', a, b);

  a := pg_temp.m('The Pollster', 'Get someone to ask the group a "would you rather" question.', 'hard', 'group', false, null, 'duo');
  b := pg_temp.m('Question Master', 'Ask the group two "would you rather" questions tonight.', 'medium', 'group', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Would You Rather', a, b);

  a := pg_temp.m('The Fan', 'Get someone to recommend a series to you.', 'easy', 'conversation', false, null, 'duo');
  b := pg_temp.m('The Critic', 'Recommend a series to at least three people tonight.', 'easy', 'conversation', false, null, 'duo');
  insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id) values ('Binge Watch', a, b);
end $$;
