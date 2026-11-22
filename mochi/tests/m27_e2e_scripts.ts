// Luau test scripts for the M27 cross-milestone integration E2E suite.

export const SHOP_LOGIC_MODULE = `
local cfg = table.freeze({ discount = 10 })
local M = {}
function M.effectivePrice(raw)
  local price = raw
  price -= cfg.discount
  return math.clamp(price, 0, 999)
end
function M.banner(unlocked, gold)
  local state = if unlocked then "OPEN" else "LOCKED"
  return \`Vault {state} (Gold: {gold})\`
end
return M
`;

export const HUD_CONTROLLER_SCRIPT = `
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local ShopLogic = require(RS:WaitForChild("ShopLogic"))

UIS.InputBegan:Connect(function(inp, gp)
  if inp.KeyCode == Enum.KeyCode.E then
    print("KEY_E:" .. tostring(gp))
  end
end)

local App = function()
  local status, setStatus = React.useState(ShopLogic.banner(false, 120))
  local note, setNote = React.useState("")
  React.useEffect(function()
    local conn = RS:WaitForChild("HudUpdated").Event:Connect(function(nextText)
      setStatus(nextText)
    end)
    return function() conn:Disconnect() end
  end, {})
  return React.createElement(React.Fragment, nil,
    React.createElement("CanvasGroup", { Name = "ShopHud", GroupTransparency = 0.1 },
      React.createElement("UIStroke", { Color = Color3.fromRGB(56, 189, 248), Thickness = 2 }),
      React.createElement("UIGradient", { Color = ColorSequence.new(Color3.fromRGB(15, 23, 42), Color3.fromRGB(30, 41, 59)) }),
      React.createElement("TextLabel", { Name = "Banner", Text = status }),
      React.createElement("TextBox", {
        Name = "NoteBox",
        Text = note,
        PlaceholderText = "Add note",
        [React.Change.Text] = function(rbx) setNote(rbx.Text) end
      })
    )
  )
end
React.mount(React.createElement(App), player.PlayerGui)
`;

export const VAULT_INTERACTION_SCRIPT = `
local RS = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local CS = game:GetService("CollectionService")
local ShopLogic = require(RS:WaitForChild("ShopLogic"))

local tagged = CS:GetTagged("Interactive")
print("TAGGED:" .. tostring(#tagged))

local hl = Instance.new("Highlight", script.Parent)
hl.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
hl.Enabled = true

local bb = Instance.new("BillboardGui", script.Parent)
bb.StudsOffset = Vector3.new(0, 2.5, 0)
local bbLabel = Instance.new("TextLabel", bb)
bbLabel.Name = "VaultTag"
bbLabel.Text = "Vault"

local prompt = Instance.new("ProximityPrompt", script.Parent)
prompt.ActionText = "Unlock"
prompt.ObjectText = "Vault"
prompt.HoldDuration = 0.25
prompt.RequiresLineOfSight = true
prompt.Triggered:Connect(function()
  task.spawn(function()
    local rp = RaycastParams.new()
    rp.FilterType = Enum.RaycastFilterType.Exclude
    local hit = world:Raycast(Vector3.new(0, 1, 5), Vector3.new(0, 0, -10), rp)
    print("RAY:" .. (hit and hit.Instance.Name or "none"))

    workspace.CurrentCamera.CameraType = Enum.CameraType.Scriptable
    workspace.CurrentCamera.CFrame = CFrame.new(0, 3, 6)
    local cost = ShopLogic.effectivePrice(script.Parent:GetAttribute("Price"))
    local res = RS:WaitForChild("UnlockVault"):InvokeServer({ cost = cost })
    if res.unlocked then
      Lighting.Brightness = 3.2
      Lighting.BloomIntensity = 0.9
      hl.Enabled = false
      bbLabel.Text = "Unlocked"
      RS:WaitForChild("VaultOpened"):FireServer(cost)
      RS:WaitForChild("HudUpdated"):Fire(ShopLogic.banner(true, res.remaining))
    end
    task.wait(0.2)
    workspace.CurrentCamera.CameraType = Enum.CameraType.Custom
  end)
end)
`;
