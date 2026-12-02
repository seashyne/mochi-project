// Quick-insert Luau cookbook templates for Mochi Studio Script Editor.
// Demonstrates full runtime control over Parts, Players, Collisions, Lighting, Tween, and UI.

export interface ScriptCookbookRecipe {
  id: string;
  label: string;
  code: string;
}

export const STUDIO_SCRIPT_COOKBOOK: ScriptCookbookRecipe[] = [
  {
    id: 'kill_brick',
    label: 'KillBrick (Touched)',
    code: `-- Attach inside a Part (or run on a Hazard part)
local part = script.Parent
part.Color = Color3.fromRGB(239, 68, 68)
part.Material = Enum.Material.Neon

part.Touched:Connect(function(player)
  if player and player.respawn then
    player.respawn()
    ui.showNotification("Ouch! Respawned at checkpoint", 2)
  end
end)`
  },
  {
    id: 'coin_score',
    label: 'Coin + Score',
    code: `local part = script.Parent
local collected = false

script.onUpdate.Connect(function(dt)
  part.rotateY(120 * dt)
end)

part.onTouch(function(player)
  if collected then return end
  collected = true
  player.addScore("Coins", 10)
  part.Transparency = 1
  part.CanCollide = false
  world.playSound("coin_pickup")
  task.wait(3)
  part.Transparency = 0
  collected = false
end)`
  },
  {
    id: 'door_toggle',
    label: 'Door (Collide + Fade)',
    code: `-- Toggles solid barrier vs pass-through ghost door every 3 seconds
local door = script.Parent
task.spawn(function()
  while true do
    door.CanCollide = false
    door.Transparency = 0.65
    task.wait(3)
    door.CanCollide = true
    door.Transparency = 0
    task.wait(3)
  end
end)`
  },
  {
    id: 'tween_platform',
    label: 'Moving Platform (Tween)',
    code: `local TweenService = game:GetService("TweenService")
local part = script.Parent
local startPos = part.Position
local goalPos = Vector3.new(startPos.x + 8, startPos.y, startPos.z)

task.spawn(function()
  while true do
    local t1 = TweenService:Create(part, TweenInfo.new(2), { Position = goalPos })
    t1:Play()
    task.wait(2.2)
    local t2 = TweenService:Create(part, TweenInfo.new(2), { Position = startPos })
    t2:Play()
    task.wait(2.2)
  end
end)`
  },
  {
    id: 'day_night',
    label: 'Day/Night Lighting',
    code: `local Lighting = game:GetService("Lighting")
script.onUpdate.Connect(function(dt)
  Lighting.ClockTime = (Lighting.ClockTime + dt * 0.4) % 24
end)`
  },
  {
    id: 'hud_banner',
    label: 'Client HUD Banner',
    code: `ui.setHud("quest_banner", {
  title = "Objective",
  value = "Reach the finish platform!",
  color = "#38bdf8"
})
ui.showNotification("Welcome to the Experience!", 3)`
  }
];
