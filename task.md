# task.md

> User note: only use file2 (the cat image) for this task.
> Resolved project dir: `/mnt/p3/project/demo3d/opus5.5/graywhitecat-3d` (model: Claude Opus 5.5, agent: Claude Code).
> Task start: 2026-12-06 09:22 PST. Worktime budget 2 h → feature-freeze ≈ 11:22 PST.
> Subagents: none planned (all work inline; vision review done by the main agent).

---

good 3d
file1
https://lesswebdisk.my-team-8435.chatgpt.site/raw/u-oKDfM5n2PVKJ/3d/yuukapa/yuukapa.png
file2
https://lesswebdisk.my-team-8435.chatgpt.site/raw/u-oKDfM5n2PVKJ/prompt/graywhitecat.png


/goal build highest quality 3A 3d .build 3d scene or charecters in web, make it look same in the image, also make 3d char walk naturally and smoothly.  dont use existed files assets from other dir or internet, build from scratch by yourself
put your model name above 3d model
when build 3d scene or drawing and other vision task, do not use other skill.md use your own way to build best quality 3d model. do not use code or other software program to analize the orignal uploaded image, prefer use your vision ability directly , do not use exsited files outside the project dir donot use assets from ineternet , do not cheat,  make sure all sides views looks natural and good. use light blue as default background if bg not specify.

$work_env=
       local
$project_dir=
      project/demo3d/  $yourmodelname  /$objname-3d
$output=./dist
$worktime= 2  h
$goal_score= 98/100
$dev_tools=
           prefer web dev tech ,chrome (prefer headless),
           blender ( headless)

$subagent =
what tasks give to subagnet,which model subagent use:


and if the env error, wait for 30s then try again, wait and retry at least for 20 times if you are chatgot ,then fallback to local pc


write this whole text into task.md
when worked over $worktime try to only fix bugs and prepare to stop



## post task

update AGENTS.md remove outdated info,  new agent/continue.md to let next agent to continue and agent/status.md to show current project goal and progress, mv old continue and status.md to agent/archive dir.

push git and deploy to cloud like github page or cloudflare .

when ouput image video audio or 3d obj, create  showcase version copys files too,put the model and agent tool name below with big white font and black bg to show who created this work clearly.  save files to ./dist

createa modern clean  video 1000x1200 and 1600x1000  60s to show your works well with short important  text explain in video, mimalism clean and clear style.
show the finnal work for 10s first then show  tell user this is first iteration for 2s then show each iteration fastly in 13s, keep showing last iterstion with text overlay at end 5s then continue to show finnaly work for 30s, put  time from time of task start in minutes as overlay on video in a standout way, show time at right of model name. show model name as big text black bg at botton use 40px font size.  show agent tool name and working time in h at bottom too with smaller font.

if goal not finish write a prompt tolet next agent to continue in a editor writting including task and same dev env and rules in this prompt.
