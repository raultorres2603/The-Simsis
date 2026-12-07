# TASK-009: Interaction System and Action Menu

## Overview

Design and implement a complete action system where environment objects advertise available actions through a modern radial menu UI. Players can interact with objects (sit on benches, talk while chatting) with animations that are networked to other players.

## Goals

1. **Object-action metadata system**: Each interactable object declares what actions are available
2. **Click detection**: Raycasting to detect clicks on/near interactable objects
3. **Action menu UI**: Radial menu with icons and tooltips when clicking objects
4. **Action execution**: Sit and talk animations with proper state transitions
5. **Networking**: Broadcast actions to all players, server tracks seat occupancy
6. **Extensible architecture**: Easy to add new actions and objects in the future
7. **Collision system**: Interactable objects have physical collision so characters can't walk through them
8. **Speech bubbles**: Display chat messages as speech bubbles above character heads

## Non-Goals

- Complex physics (character physics, object manipulation)
- Inventory or item interactions
- Dialogue system or quests
- Multiple animation blending layers (advanced mocap)

## Anti-Goals

- Actions that block movement indefinitely (player must be able to cancel)
- Server-side animation validation (trust client for cosmetic animations)
- Complex state machines (keep it simple: Idle ↔ Sit, Talk is a timed overlay)

---

## 1. Object-Action Metadata System

### 1.1 Action Definition

Define actions in `packages/game-config/src/actions.ts`:

```typescript
export type ActionId = 'sit' | 'talk' | 'wave' | 'cheer' | 'clap'; // extensible

export interface ActionDefinition {
  id: ActionId;
  label: string; // i18n key
  icon: string; // lucide icon name
  animation: {
    idle?: CharacterClipRole; // e.g., 'Sitting'
    transition?: {
      in: CharacterClipRole; // e.g., 'SitDown'
      out: CharacterClipRole; // e.g., 'StandUp'
    };
  };
  duration?: number; // seconds, undefined = until cancelled
  upperBodyOnly?: boolean; // true = can combine with sitting
  networked: boolean; // true = broadcast to other players
}

export const ACTIONS: Record<ActionId, ActionDefinition> = {
  sit: {
    id: 'sit',
    label: 'actions.sit',
    icon: 'Armchair',
    animation: {
      idle: 'Sitting',
      transition: { in: 'SitDown', out: 'StandUp' },
    },
    duration: undefined, // until cancelled
    upperBodyOnly: false,
    networked: true,
  },
  talk: {
    id: 'talk',
    label: 'actions.talk',
    icon: 'MessageCircle',
    animation: {
      idle: 'Talking',
    },
    duration: 3, // 3-second animation
    upperBodyOnly: true, // can talk while sitting
    networked: true,
  },
  wave: {
    id: 'wave',
    label: 'actions.wave',
    icon: 'Hand',
    animation: {
      idle: 'Waving',
    },
    duration: 2,
    upperBodyOnly: true,
    networked: true,
  },
  // Future actions (no animations yet):
  cheer: {
    id: 'cheer',
    label: 'actions.cheer',
    icon: 'PartyPopper',
    animation: {},
    networked: true,
  },
  clap: { id: 'clap', label: 'actions.clap', icon: 'Hands', animation: {}, networked: true },
};
```

### 1.2 Interactable Object Metadata

Each interactable object component declares its actions:

```typescript
// In apps/web/src/game/scene/StreetFurniture.tsx

interface BenchProps {
  position: [number, number];
  rotation: number;
  actions: ActionId[];
  seats: SeatDefinition[];
}

interface SeatDefinition {
  index: number;
  offset: [number, number, number]; // local offset from bench origin
  rotation: number; // character rotation when sitting
}

const BENCHES: readonly BenchProps[] = [
  {
    position: [0.2, 7.7],
    rotation: Math.PI,
    actions: ['sit'],
    seats: [
      { index: 0, offset: [-0.4, 0, 0], rotation: Math.PI },
      { index: 1, offset: [0, 0, 0], rotation: Math.PI },
      { index: 2, offset: [0.4, 0, 0], rotation: Math.PI },
    ],
  },
  // ... other benches
];
```

### 1.3 Interactable Registry

Global registry of all interactable objects in the scene:

```typescript
// apps/web/src/game/interactions/InteractableRegistry.ts

export interface InteractableObject {
  id: string; // unique ID (e.g., 'bench-0', 'bench-1')
  type: string; // e.g., 'bench'
  position: [number, number]; // world XZ
  rotation: number;
  actions: ActionId[];
  seats?: SeatDefinition[];
  bounds: { radius: number }; // interaction radius
}

export class InteractableRegistry {
  private objects = new Map<string, InteractableObject>();

  register(obj: InteractableObject) {
    this.objects.set(obj.id, obj);
  }

  unregister(id: string) {
    this.objects.delete(id);
  }

  getObjectAt(worldX: number, worldZ: number): InteractableObject | null {
    for (const obj of this.objects.values()) {
      const dx = worldX - obj.position[0];
      const dz = worldZ - obj.position[1];
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist <= obj.bounds.radius) return obj;
    }
    return null;
  }

  getAll(): InteractableObject[] {
    return Array.from(this.objects.values());
  }
}

export const interactableRegistry = new InteractableRegistry();
```

---

## 2. Click Detection

### 2.1 Raycasting to Ground

Reuse existing `screenToWorld` from `clickToMove.ts` to get the world-space click position.

### 2.2 Object Hit Testing

When the player clicks (and not in movement mode), check if the click is near an interactable object:

```typescript
// In ClickToMoveInput component

const handleObjectClick = useCallback(
  (event: MouseEvent): InteractableObject | null => {
    const world = resolveWorldTarget(event);
    if (!world) return null;

    const obj = interactableRegistry.getObjectAt(world.x, world.z);
    if (obj) {
      event.stopPropagation(); // prevent movement
      return obj;
    }
    return null;
  },
  [resolveWorldTarget],
);
```

### 2.3 Menu Trigger

If an object is clicked, open the action menu. Otherwise, proceed with movement.

---

## 3. Action Menu UI

### 3.1 Radial Menu Component

Modern radial menu that appears near the clicked object:

```typescript
// apps/web/src/ui/hud/ActionMenu.tsx

interface ActionMenuProps {
  object: InteractableObject;
  onClose: () => void;
  onAction: (actionId: ActionId) => void;
}

export function ActionMenu({ object, onClose, onAction }: ActionMenuProps) {
  const { t } = useTranslation();
  const [hoveredAction, setHoveredAction] = useState<ActionId | null>(null);

  const actions = object.actions.map((id) => ACTIONS[id]);
  const angleStep = (Math.PI * 2) / actions.length;
  const radius = 80; // pixels from center

  return (
    <div className="action-menu" onClick={onClose}>
      <div className="action-menu__center" />
      {actions.map((action, i) => {
        const angle = i * angleStep - Math.PI / 2; // start at top
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;

        return (
          <button
            key={action.id}
            className="action-menu__item"
            style={{ transform: `translate(${x}px, ${y}px)` }}
            onClick={(e) => {
              e.stopPropagation();
              onAction(action.id);
            }}
            onMouseEnter={() => setHoveredAction(action.id)}
            onMouseLeave={() => setHoveredAction(null)}
          >
            <Icon name={action.icon} size={32} />
            {hoveredAction === action.id && (
              <span className="action-menu__tooltip">{t(action.label)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
```

### 3.2 Menu Positioning

Position the menu in screen space based on the object's world position:

```typescript
// Project object world position to screen coordinates
const screenPos = object.position.clone().project(camera);
const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
const y = (-screenPos.y * 0.5 + 0.5) * window.innerHeight;
```

### 3.3 Styling

Modern, glassmorphic design matching the existing HUD:

```css
/* apps/web/src/styles/hud.css */

.action-menu {
  position: fixed;
  inset: 0;
  pointer-events: auto;
  z-index: 200;
}

.action-menu__item {
  position: absolute;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--glass);
  border: 2px solid var(--glass-border);
  backdrop-filter: blur(12px);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.action-menu__item:hover {
  background: var(--glass-hover);
  border-color: var(--accent);
  transform: translate(var(--x), var(--y)) scale(1.1);
}

.action-menu__tooltip {
  position: absolute;
  top: -32px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--glass-strong);
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
}
```

---

## 4. Action Execution

### 4.1 Animation State Machine Extension

Extend `CharacterClipRole` in `characterAnimation.ts`:

```typescript
export type CharacterClipRole =
  'Idle' | 'Walk' | 'Run' | 'Wave' | 'SitDown' | 'Sitting' | 'StandUp' | 'Talking';
```

### 4.2 Action State

Track the player's current action in `localPlayerRuntime`:

```typescript
export const localPlayerRuntime: {
  // ... existing fields
  currentAction: ActionId | null;
  actionStartedAt: number;
  seatedObject: { id: string; seatIndex: number } | null;
};
```

### 4.3 Action Execution Logic

When an action is triggered:

```typescript
async function executeAction(actionId: ActionId, object?: InteractableObject) {
  const action = ACTIONS[actionId];
  if (!action) return;

  // Cancel current action if any
  if (localPlayerRuntime.currentAction) {
    await cancelCurrentAction();
  }

  // Transition animation (e.g., sit down)
  if (action.animation.transition?.in) {
    playAnimation(action.animation.transition.in);
    await waitForAnimationEnd(action.animation.transition.in);
  }

  // Idle animation (e.g., sitting)
  localPlayerRuntime.currentAction = actionId;
  localPlayerRuntime.actionStartedAt = Date.now();
  if (object) {
    localPlayerRuntime.seatedObject = { id: object.id, seatIndex: 0 };
  }

  if (action.animation.idle) {
    playAnimation(action.animation.idle);
  }

  // Duration-based actions (e.g., talk for 3 seconds)
  if (action.duration) {
    setTimeout(() => cancelCurrentAction(), action.duration * 1000);
  }

  // Network broadcast
  if (action.networked) {
    roomClient.sendAction({
      actionId,
      objectId: object?.id,
      seatIndex: object ? 0 : undefined,
    });
  }
}

async function cancelCurrentAction() {
  const action = ACTIONS[localPlayerRuntime.currentAction!];
  if (!action) return;

  // Transition out (e.g., stand up)
  if (action.animation.transition?.out) {
    playAnimation(action.animation.transition.out);
    await waitForAnimationEnd(action.animation.transition.out);
  }

  localPlayerRuntime.currentAction = null;
  localPlayerRuntime.seatedObject = null;
  playAnimation('Idle');
}
```

### 4.4 Seat Occupation

When sitting, lock the character to the seat position:

```typescript
if (localPlayerRuntime.seatedObject) {
  const obj = interactableRegistry.objects.get(localPlayerRuntime.seatedObject.id);
  if (obj && obj.seats) {
    const seat = obj.seats[localPlayerRuntime.seatedObject.seatIndex];
    const worldX = obj.position[0] + seat.offset[0];
    const worldZ = obj.position[1] + seat.offset[2];
    localPlayerRuntime.position = { x: worldX, z: worldZ };
    localPlayerRuntime.rotation = seat.rotation;
  }
}
```

### 4.5 Movement Cancellation

If the player tries to move while performing an action, cancel the action first:

```typescript
// In PlayerAvatar useFrame

if (localPlayerRuntime.currentAction && (keysPressed || clickTarget)) {
  cancelCurrentAction();
}
```

---

## 5. Networking

### 5.1 Protocol Extension

Add `player-action` message to `game-types`:

```typescript
export type ServerMessage =
  | // ... existing
  | {
      type: 'player-action';
      playerId: string;
      actionId: ActionId;
      objectId?: string;
      seatIndex?: number;
      timestamp: number;
    };

export type ClientMessage =
  | // ... existing
  | {
      type: 'action';
      actionId: ActionId;
      objectId?: string;
      seatIndex?: number;
    };
```

### 5.2 Server-Side Handling

In `PlazaRoom.ts`:

```typescript
case 'action': {
  if (!attachment.player) return;
  const { actionId, objectId, seatIndex } = parsed;

  // Validate action exists
  if (!ACTIONS[actionId]) {
    this.sendError(ws, 'invalid-action', 'Unknown action');
    return;
  }

  // Validate seat occupancy
  if (objectId && seatIndex !== undefined) {
    const obj = this.interactables.get(objectId);
    if (!obj) {
      this.sendError(ws, 'invalid-object', 'Object not found');
      return;
    }
    const seatKey = `${objectId}-${seatIndex}`;
    const occupant = this.seatOccupancy.get(seatKey);
    if (occupant && occupant !== attachment.player.id) {
      this.sendError(ws, 'seat-occupied', 'Seat is already occupied');
      return;
    }
    // Update occupancy
    if (actionId === 'sit') {
      this.seatOccupancy.set(seatKey, attachment.player.id);
    } else if (actionId === 'stand') {
      this.seatOccupancy.delete(seatKey);
    }
  }

  // Broadcast to all players
  this.broadcast({
    type: 'player-action',
    playerId: attachment.player.id,
    actionId,
    objectId,
    seatIndex,
    timestamp: Date.now(),
  });
  return;
}
```

### 5.3 Seat Occupancy Tracking

```typescript
class PlazaRoom {
  private seatOccupancy = new Map<string, string>(); // `${objectId}-${seatIndex}` -> playerId

  // Clear occupancy on disconnect
  override onDisconnect(playerId: string) {
    for (const [seatKey, occupantId] of this.seatOccupancy.entries()) {
      if (occupantId === playerId) {
        this.seatOccupancy.delete(seatKey);
      }
    }
  }
}
```

### 5.4 Client-Side Handling

In `useRoomStore`:

```typescript
export const useRoomStore = create((set) => ({
  // ... existing
  playerActions: new Map<string, { actionId: ActionId; timestamp: number }>(),

  setPlayerAction: (playerId: string, actionId: ActionId) => {
    set((state) => ({
      playerActions: new Map(state.playerActions).set(playerId, {
        actionId,
        timestamp: Date.now(),
      }),
    }));
  },
}));
```

In `roomClient`:

```typescript
case 'player-action':
  useRoomStore.getState().setPlayerAction(parsed.playerId, parsed.actionId);
  break;
```

In `RemoteAvatars`:

```typescript
const playerAction = useRoomStore((state) => state.playerActions.get(player.id));

useEffect(() => {
  if (playerAction) {
    executeRemoteAction(player.id, playerAction.actionId);
  }
}, [playerAction]);
```

---

## 6. Animation Assets

### 6.1 Required Animations

Prepare the following Mixamo animations as GLB files:

| Animation | Source                             | Clip Name | Notes           |
| --------- | ---------------------------------- | --------- | --------------- |
| SitDown   | `common-gestures/sitting.fbx`      | `SitDown` | First 30 frames |
| Sitting   | `male-locomotion/sitting idle.fbx` | `Sitting` | Loop            |
| StandUp   | `common-gestures/stand up.fbx`     | `StandUp` | Full clip       |
| Talking   | `common-gestures/talking-1.fbx`    | `Talking` | Loop, 3 seconds |

### 6.2 Asset Preparation

Use the same pipeline as TASK-003:

```bash
# For each FBX:
assimp export input.fbx output.glb
npx @gltf-transform/cli optimize output.glb output.glb --compress false --texture-compress webp
```

Add to `assetManifest.ts`:

```typescript
export const ASSET_PATHS = {
  // ... existing
  sitDown: '/assets/models/animations/sit-down.glb',
  sitting: '/assets/models/animations/sitting.glb',
  standUp: '/assets/models/animations/stand-up.glb',
  talking: '/assets/models/animations/talking.glb',
};
```

---

## 7. UI Components

### 7.1 ActionMenu

- **Location**: `apps/web/src/ui/hud/ActionMenu.tsx`
- **Trigger**: Click on interactable object
- **Behavior**: Show radial menu with action icons, hover shows tooltip, click executes action
- **Styling**: Glassmorphic, 56px circular buttons, backdrop blur

### 7.2 ActionIndicator

Visual feedback when an action is in progress:

```typescript
// Show a small icon above the character's head
export function ActionIndicator({ actionId }: { actionId: ActionId }) {
  const action = ACTIONS[actionId];
  return (
    <Html position={[0, 2.2, 0]} center>
      <div className="action-indicator">
        <Icon name={action.icon} size={24} />
      </div>
    </Html>
  );
}
```

### 7.3 Speech Bubbles (Dialog System)

#### 7.3.1 Requirement

When a character sends a chat message, display a speech bubble above their head (like The Sims). This provides immediate visual feedback and makes conversations more visible in the 3D world.

#### 7.3.2 Design

**Visual Design:**

- Rounded rectangle with tail pointing down
- White background with subtle border (matches HUD glassmorphic style)
- Max width: 300px, padding: 12px
- Font: 14px, wraps text at word boundaries
- Fade-in animation (200ms), hold for 5 seconds, fade-out (200ms)
- Position: 2.5 units above character head

**Behavior:**

- Appears when player sends a chat message
- Shows the exact message text
- Stacks if multiple messages sent quickly (max 2 visible, oldest fades first)
- Networked: all players see each other's speech bubbles
- Only visible when character is in camera frustum

#### 7.3.3 Component Structure

```typescript
// apps/web/src/ui/hud/SpeechBubble.tsx

interface SpeechBubbleProps {
  message: string;
  playerId: string;
  position: { x: number; y: number; z: number };
  createdAt: number;
}

export function SpeechBubble({ message, position, createdAt }: SpeechBubbleProps) {
  const [visible, setVisible] = useState(false);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    // Fade in
    setTimeout(() => {
      setVisible(true);
      setOpacity(1);
    }, 50);

    // Fade out after 5 seconds
    const fadeTimer = setTimeout(() => {
      setOpacity(0);
      setTimeout(() => setVisible(false), 200);
    }, 5000);

    return () => clearTimeout(fadeTimer);
  }, [createdAt]);

  if (!visible) return null;

  return (
    <Html position={[position.x, position.y + 2.5, position.z]} center>
      <div
        className="speech-bubble"
        style={{
          opacity,
          transition: 'opacity 200ms ease-in-out',
        }}
      >
        <div className="speech-bubble__content">{message}</div>
        <div className="speech-bubble__tail" />
      </div>
    </Html>
  );
}
```

#### 7.3.4 Integration with Chat System

```typescript
// apps/web/src/ui/hud/ChatDock.tsx

export function ChatDock() {
  // ... existing code ...

  const handleSend = () => {
    if (!message.trim()) return;

    // Send to chat dock (existing)
    roomClient.sendChat(message);

    // Create speech bubble (new)
    useGameStore.getState().addSpeechBubble({
      playerId: localPlayerId,
      message,
      position: localPlayerRuntime.position,
      timestamp: Date.now(),
    });

    setMessage('');
  };

  // ... rest of component ...
}
```

#### 7.3.5 Store Management

```typescript
// apps/web/src/state/useGameStore.ts

interface SpeechBubbleData {
  id: string;
  playerId: string;
  message: string;
  position: { x: number; y: number; z: number };
  createdAt: number;
}

export const useGameStore = create((set) => ({
  // ... existing state ...

  speechBubbles: [] as SpeechBubbleData[],

  addSpeechBubble: (bubble: Omit<SpeechBubbleData, 'id'>) => {
    set((state) => ({
      speechBubbles: [
        ...state.speechBubbles.filter((b) => Date.now() - b.createdAt < 5000), // Remove old
        { ...bubble, id: crypto.randomUUID() },
      ].slice(-2), // Max 2 bubbles
    }));
  },

  removeSpeechBubble: (id: string) => {
    set((state) => ({
      speechBubbles: state.speechBubbles.filter((b) => b.id !== id),
    }));
  },
}));
```

#### 7.3.6 Rendering in Characters

```typescript
// apps/web/src/game/scene/Characters.tsx

export function PlayerAvatar() {
  const speechBubbles = useGameStore((state) =>
    state.speechBubbles.filter((b) => b.playerId === localPlayerId),
  );

  return (
    <group ref={groupRef}>
      {/* Existing character model */}
      <CharacterModel ... />

      {/* Speech bubbles */}
      {speechBubbles.map((bubble) => (
        <SpeechBubble
          key={bubble.id}
          message={bubble.message}
          playerId={bubble.playerId}
          position={localPlayerRuntime.position}
          createdAt={bubble.createdAt}
        />
      ))}
    </group>
  );
}

export function RemoteAvatars() {
  // Similar for remote players
  const players = useRoomStore((state) => state.players);

  return (
    <>
      {players.map((player) => (
        <group key={player.id}>
          <CharacterModel ... />
          {/* Render speech bubbles for this player */}
          <PlayerSpeechBubbles playerId={player.id} position={player.position} />
        </group>
      ))}
    </>
  );
}
```

#### 7.3.7 Styling

```css
/* apps/web/src/styles/hud.css */

.speech-bubble {
  position: relative;
  background: var(--hud-glass-bg);
  border: 2px solid var(--hud-glass-border);
  border-radius: 12px;
  padding: 8px 12px;
  max-width: 200px;
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: none;
}

.speech-bubble__content {
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.4;
  color: var(--hud-text);
  word-wrap: break-word;
}

.speech-bubble__tail {
  position: absolute;
  bottom: -8px;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-top: 8px solid var(--hud-glass-border);
}
```

#### 7.3.8 Networking

Speech bubbles are **client-side only** for performance:

- Each client renders their own bubbles based on chat messages they receive
- No need to broadcast bubble positions (they're derived from character positions)
- Chat messages are already networked via `sendChat()`

When a client receives a chat message from another player, they create a speech bubble at that player's current position:

```typescript
// In roomClient.ts, handle incoming chat
case 'chat':
  const senderPosition = useRoomStore.getState().getPlayerPosition(parsed.authorId);
  if (senderPosition) {
    useGameStore.getState().addSpeechBubble({
      playerId: parsed.authorId,
      message: parsed.message,
      position: senderPosition,
      timestamp: Date.now(),
    });
  }
  break;
```

---

## 8. Implementation Plan

### Phase 1: Infrastructure (no animations yet)

1. **Object-action metadata**: Define `ActionDefinition`, `InteractableObject`, registry
2. **Click detection**: Extend `ClickToMoveInput` to check for interactable objects
3. **Action menu UI**: Build `ActionMenu` component with radial layout
4. **Stub actions**: Menu appears but actions do nothing (console.log)

### Phase 2: Sit Action

1. **Prepare assets**: Export sit-down, sitting, stand-up GLBs
2. **Animation state machine**: Add `SitDown`, `Sitting`, `StandUp` roles
3. **Action execution**: Implement sit/stand logic with transitions
4. **Seat occupation**: Lock character to seat position, prevent overlap
5. **Movement cancellation**: Stand up when player moves

### Phase 3: Talk Action

1. **Prepare assets**: Export talking GLB
2. **Animation state machine**: Add `Talking` role (upper-body overlay)
3. **Chat integration**: Trigger talk animation when sending a message
4. **Duration**: Auto-cancel after 3 seconds

### Phase 4: Networking

1. **Protocol**: Add `action`/`player-action` messages
2. **Server validation**: Check action exists, seat not occupied
3. **Broadcast**: Send action to all players
4. **Remote avatars**: Play action animations for other players

### Phase 5: Polish

1. **Seat capacity**: Multiple players per bench (different seats)
2. **Menu animations**: Fade in/out, scale on hover
3. **Tooltips**: Show action name on hover
4. **i18n**: Add action labels to `i18n.ts`
5. **Tests**: Unit tests for registry, hit testing, state machine

---

## 9. Acceptance Criteria

### 9.1 Object-Action Metadata

- [ ] Each interactable object declares its available actions
- [ ] Registry tracks all interactable objects in the scene
- [ ] Click detection identifies the nearest interactable object within bounds

### 9.2 Action Menu UI

- [ ] Clicking an object opens a radial menu with action icons
- [ ] Hovering an icon shows a tooltip with the action name
- [ ] Clicking an icon executes the action
- [ ] Clicking outside the menu closes it
- [ ] Menu is positioned in screen space near the object

### 9.3 Sit Action

- [ ] Clicking a bench shows "Sit" action
- [ ] Performing sit plays sit-down animation, then transitions to sitting idle
- [ ] Character is locked to the seat position
- [ ] Moving (WASD or click) triggers stand-up animation and returns to idle
- [ ] Multiple players can sit on the same bench (different seats)
- [ ] Server prevents two players from sitting in the same seat

### 9.4 Talk Action

- [ ] Sending a chat message triggers talk animation (upper-body)
- [ ] Animation plays for 3 seconds then auto-cancels
- [ ] Can talk while sitting (animations don't conflict)
- [ ] Other players see the talk animation (networked)

### 9.5 Networking

- [ ] Actions are broadcast to all players in the room
- [ ] Server validates action exists and seat is not occupied
- [ ] Remote avatars play the correct action animations
- [ ] Seat occupancy is cleared on disconnect

### 9.6 Tests

- [ ] Unit tests for `InteractableRegistry` (register, unregister, getObjectAt)
- [ ] Unit tests for action state machine (transitions, cancellations)
- [ ] Unit tests for seat occupation logic
- [ ] Integration test: click object → menu appears → perform action → animation plays
- [ ] Network test: two clients, one sits, other sees it

### 9.7 Collision System

- [ ] Bench footprints are added to `COLLIDERS` in `world.ts` (AABB for rotated benches)
- [ ] Characters cannot walk through interactable objects (client and server)
- [ ] Pathfinding avoids interactable objects
- [ ] A walking player cannot pass through a seated player (server-authoritative)
- [ ] A seated player cannot be pushed by other players
- [ ] Standing up places the player on a walkable approach point, not inside the bench box
- [ ] Disconnecting while seated frees the seat and removes the dynamic obstacle

### 9.8 Speech Bubbles

- [ ] Sending a chat message displays a speech bubble above the character
- [ ] Speech bubble fades in smoothly (200ms)
- [ ] Speech bubble disappears after 5 seconds
- [ ] Speech bubble fades out smoothly (200ms)
- [ ] Multiple messages stack (max 2 visible, oldest fades first)
- [ ] Other players see speech bubbles (networked via chat)
- [ ] Speech bubbles are hidden when character is off-screen

---

## 10. File Structure

```
apps/web/src/game/
├── interactions/
│   ├── InteractableRegistry.ts       # Global registry
│   ├── actions.ts                    # Action definitions
│   └── actionExecutor.ts             # Action execution logic
├── scene/
│   ├── StreetFurniture.tsx           # Add actions/seats metadata
│   └── Characters.tsx                # Extend with action animations
└── systems/
    └── localPlayer.ts                # Add currentAction, seatedObject fields

apps/web/src/ui/hud/
├── ActionMenu.tsx                    # Radial menu component
└── ActionIndicator.tsx               # In-world action icon

apps/web/src/styles/
└── hud.css                           # Action menu styles

packages/game-config/src/
├── actions.ts                        # Action definitions (shared)
└── i18n.ts                           # Action labels

packages/game-types/src/
└── index.ts                          # Add player-action message

packages/validation/src/
└── index.ts                          # Add action message schemas

apps/game-server/src/rooms/
└── PlazaRoom.ts                      # Handle action messages, seat occupancy

assets-src/mixamo/animations/
├── common-gestures/sitting.fbx       # Sit-down transition
├── common-gestures/stand up.fbx      # Stand-up transition
├── common-gestures/talking-1.fbx     # Talk animation
└── male-locomotion/sitting idle.fbx  # Sitting idle loop
```

---

## 11. Open Questions

1. **Seat capacity**: Should benches have 3 seats (current design) or be simplified to 1 seat per bench for MVP?
2. **Menu style**: Radial menu (recommended for 1-6 actions) or linear list?
3. **Talk animation scope**: Full-body or upper-body only? (Upper-body allows sit+talk)
4. **Action cancellation**: Should actions auto-cancel after N seconds, or wait for player input?
5. **Future actions**: Which gestures from the Mixamo inventory should be prioritized? (cheer, clap, laugh, dance?)

---

## 12. Future Work

- **More actions**: Cheer, clap, laugh, dance (use existing Mixamo assets)
- **Object interactions**: Drink at café, play on playground, look at fountain
- **Animation blending**: Smooth transitions between actions (e.g., sit → talk → stand)
- **Procedural animations**: Idle variations (looking around, stretching)
- **Emote wheel**: Quick-access menu for common actions (wave, cheer, clap)

---

## 13. Collision System for Interactable Objects

### 13.1 Problem

Currently, interactable objects like benches can be walked through by characters. This breaks immersion and makes the world feel intangible.

### 13.2 Object collision

The single collision predicate today is `isWalkable(position, radius)` in
`packages/game-config/src/world.ts`. It reads `COLLIDERS` (axis-aligned rectangles) and is used by
`moveWithCollision` on both the client and the server, and by the pathfinding grid builder. Add a
collider for **every solid prop in the plaza** to `COLLIDERS` in `world.ts` (rotated props become
their axis-aligned bounding box) so movement, click-to-move, and A* all respect them with no new
collision path.

Props and their scene positions (from `StreetFurniture.tsx`, `Nature.tsx`, and the café):

| Prop group       | Positions                                                                                           | Footprint (approx.)                                |
| ---------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Benches (3)      | `(0.2, 7.7) rot π`, `(7.6, 1.9) rot -π/2`, `(-4.9, 6.5) rot 2.5`                                    | 2.0 × 0.5, rotated → AABB                          |
| Street lamps (4) | `(±8.8, ±8.8)`                                                                                      | 0.6 × 0.6 (base)                                   |
| Flower beds (4)  | `(±4.8, ±4.8)`                                                                                      | radius 1.24 → AABB 2.48 × 2.48                     |
| Café tables (2)  | `(-7.4, -1.6)`, `(-10.7, -0.9)`                                                                     | table radius 0.72; three chairs at ±0.92 around it |
| Menu board       | `(-5.9, -2.6) rot 0.35`                                                                             | ~0.9 × 0.5                                         |
| Bushes (7)       | `(-5.2,-3.7)`, `(-12.6,3.2)`, `(6.2,4.1)`, `(13.9,4.6)`, `(-7.4,11.6)`, `(4.8,12.9)`, `(12.4,-2.6)` | radius 0.45–0.65                                   |

Buildings (`cafe`, `residence`, `house`, `playground`) and the fountain already have colliders.
Trees are outside the walkable bounds, so no trunk collider is required. Decorative grass tufts are
not colliders. If a future prop is added, its collider must be added with it.

The café chairs are solid; the seat itself is reached by the sit action (the character is placed on
the seat, then stands on the chair's approach point), so the collider never traps a seated player.
The same applies to benches.

```typescript
// packages/game-config/src/world.ts — COLLIDERS additions (example shape)
{ minX: -0.9, maxX: 1.3, minZ: 7.35, maxZ: 8.05, label: 'bench-0' },
{ minX: 7.25, maxX: 7.95, minZ: 0.9, maxZ: 2.9, label: 'bench-1' },
{ minX: -5.85, maxX: -3.95, minZ: 5.55, maxZ: 7.45, label: 'bench-2' },
{ minX: 8.5, maxX: 9.1, minZ: 8.5, maxZ: 9.1, label: 'lamp-ne' },
// ... lamps, flower beds, tables, chairs, menu board, bushes
```

`isWalkable` already tests `PLAYER_RADIUS` around each collider, so a character cannot stand inside
or brush through any prop. Update `world.test.ts` to assert the new colliders block movement, and
update the pathfinding fixture expectations if a collider changes an existing test path. Confirm
`PLAYER_START` and existing spawn points remain walkable.

### 13.3 Player-vs-player collision (sitting characters)

Object collision alone is not enough: player 2 must not walk through player 1 when player 1 is
sitting on a bench. The current game has no player-vs-player collision, so this is added as a
**server-authoritative dynamic obstacle**:

- **Server** (`PlazaRoom.ts`): the room tracks each player's current position (already in the socket
  attachment). On every `move`, after the existing step clamp, the server checks the next position
  against every **seated** player using a separation distance of `2 * PLAYER_RADIUS` (or
  `PLAYER_COLLISION_RADIUS`, introduce a shared constant). If the step would overlap a seated
  player, the server keeps the previous position and does not rebroadcast the overlapping step.
  - Only seated players are dynamic obstacles in this task; walking players may still pass through
    each other (no expensive pairwise checks at 10 Hz for everyone). Document this limitation.
  - The server stores `seatedPosition` and `seatedRotation` on the socket attachment when the action
    message marks a player seated, and clears them on stand/cancel/disconnect.
- **Client** (`Characters.tsx` + `characterMovement` helpers): the local follower and the remote
  avatars treat seated remote players as blocking circles with the same radius, so the local
  prediction matches the server decision and the player does not visually slide through a seated
  character before the server snaps them back.
- **Seat exception:** a seated player's own position is set to the seat point and their movement is
  locked (no WASD/click movement while seated). The bench collider does not push the seated player
  out because seated players do not run `moveWithCollision`; the server also skips object-collision
  resolution for seated players while they remain seated. On stand-up, the player is placed on the
  seat-approach point (in front of the bench, walkable) so they never stand inside the bench box.

**Acceptance:**

- Player 2 cannot enter the space occupied by a seated player 1 (server rejects and the client does
  not pass through).
- A seated player cannot be pushed by other players.
- Standing up moves the player to a walkable approach point, not inside the bench collider.
- Disconnecting while seated frees the seat and removes the dynamic obstacle.

---

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** TASK-009 introduces a new interaction system with object-action metadata, a radial
  action menu UI, new character animations (sit, talk), collision for interactable objects, and
  speech bubbles above character heads. The Game Codex and Engineering Manual must reflect these
  new systems so players understand how to interact with the world and engineers can maintain the
  architecture.
- **Game Codex:**
  - `docs/game/controls.md` — **update.** Add "Interacting with objects" section explaining how to
    click objects to open the action menu, hover for tooltips, and click actions to perform them.
    Document that movement (WASD or click-to-move) cancels current actions.
  - `docs/game/systems.md` — **update.** Add "Interaction system" section documenting the
    InteractableRegistry, object-action metadata, radial menu UI, action state machine (Idle ↔ Sit,
    Talk overlay), seat occupation logic, collision for interactable objects, and speech bubbles.
  - `docs/game/hud.md` — **update.** Add "Action menu" section documenting the radial menu UI
    component, icon display, tooltip behavior, and screen-space positioning. Add "Speech bubbles"
    section documenting the chat bubble UI, fade animations, and stacking behavior.
  - `docs/game/characters.md` — **update.** Add "Sit and talk animations" section documenting when
    sit-down, sitting idle, stand-up, and talk animations trigger, and that talk is an upper-body
    overlay that can combine with sitting. Add "Speech bubbles" section documenting when bubbles
    appear above character heads.
- **Engineering Manual:**
  - `docs/technical/architecture.md` — **update.** Add "Interaction system" subsection documenting
    the InteractableRegistry class, action executor, seat occupancy tracking on the server, and the
    flow from click detection → menu UI → action execution → network broadcast. Add "Collision
    system for interactable objects" subsection documenting how interactable objects integrate with
    the existing collision system. Add "Speech bubble system" subsection documenting the
    SpeechBubble component, store management, and integration with chat.
  - `docs/technical/networking.md` — **update.** Document the new `action` client message and
    `player-action` server message, including seat validation and occupancy tracking.
  - `docs/technical/testing.md` — **update.** Add interaction system test coverage: unit tests for
    InteractableRegistry, action state machine, seat occupation logic, collision detection for
    interactable objects; integration tests for click-to-interact flow and speech bubble lifecycle;
    network tests for remote action playback.
- **ADRs:** `docs/adr/` — **none.** The interaction system is a feature addition, not an
  architectural decision. If a future task replaces the radial menu with a different UI paradigm or
  migrates to a different animation blending system, that would merit an ADR.
