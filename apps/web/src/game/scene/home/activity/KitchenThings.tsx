import { PLATE_COUNT, getMealSpot, plateInTheWay, plateSpot } from '@the-simsis/game-config';
import type { HomeItem, HomePlate } from '@the-simsis/game-types';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { dishOnWorktop } from '../../../../home/homeKitchen';
import { useRoomStore } from '../../../../state/useRoomStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import { getLocalActionSnapshot, subscribeLocalAction } from '../../../interactions/localActions';
import { findInteractable, getActiveHouse } from '../../../world/activeWorld';
import { worktopSpot } from '../../../world/homeActivity';
import type { HomeKit } from '../HomeFurniture';
import { DishModel, PlateModel } from './props';

/** The food that is out and the dirty plates (TASK-087), where they were left. */
export function KitchenThings({ palette, items }: HomeKit & { items: readonly HomeItem[] }) {
  const kitchen = useWorldStore((state) => state.kitchen);
  const activity = useWorldStore((state) => state.activity);
  const missing = useWorldStore((state) => state.delivery?.missing);
  const plates = useShownPlates(kitchen?.plates ?? NONE);
  const dish = dishOnWorktop(kitchen);
  // Who serves it, stores it or washes it has it in the hands.
  const request = activity?.request;
  const handled =
    request && 'dish' in request ? request.dish.id : request?.kind === 'wash' && request.plate.id;
  return (
    <>
      {dish && dish.id !== handled ? (
        <Dish
          key={`${dish.id}${dish.servings}`}
          palette={palette}
          recipeId={dish.recipeId}
          servings={dish.servings}
          cookedServings={dish.cookedServings}
          items={items}
          missing={missing}
        />
      ) : null}
      {plates
        .slice(0, PLATE_COUNT)
        .map((plate) =>
          plate.id === handled ? null : <DirtyPlate key={plate.id} plate={plate} items={items} />,
        )}
    </>
  );
}

const NONE: readonly HomePlate[] = [];

/** While somebody eats, or is still at the table after it, their plate is the one they eat from. */
function useShownPlates(plates: readonly HomePlate[]): readonly HomePlate[] {
  const { seated } = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );
  const isEating = useRoomStore((state) =>
    Boolean(state.selfId && state.latestMeals[state.selfId]),
  );
  if (seated?.actionId !== 'dine' || !isEating) return plates;
  const spot = getMealSpot(findInteractable(seated.objectId), seated.seatIndex);
  const own = spot && plateInTheWay(plates, spot);
  return own ? plates.filter((plate) => plate !== own) : plates;
}

function Dish({
  palette,
  recipeId,
  servings,
  cookedServings,
  items,
  missing,
}: Pick<HomeKit, 'palette'> & {
  recipeId: HomePlate['recipeId'];
  servings: number;
  cookedServings: number;
  items: readonly HomeItem[];
  missing: ReadonlySet<string> | undefined;
}) {
  const model = useMemo(() => {
    const dish = new DishModel(recipeId, cookedServings, palette);
    dish.show({ servings, main: 1, cut: 1, cooked: 1 });
    return dish;
  }, [recipeId, servings, cookedServings, palette]);
  useEffect(() => () => model.dispose(), [model]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the worktop is worked out from these
  const spot = useMemo(() => worktopSpot(), [items, missing]);
  if (!spot) return null;
  return (
    <primitive
      object={model.object}
      position={[spot.x, spot.y, spot.z]}
      rotation-y={spot.rotation}
    />
  );
}

function DirtyPlate({ plate, items }: { plate: HomePlate; items: readonly HomeItem[] }) {
  const model = useMemo(() => {
    const result = new PlateModel(plate.recipeId);
    result.show({ dirt: 1 });
    return result;
  }, [plate.recipeId]);
  const { x, y, z } = useMemo(() => plateSpot(items, getActiveHouse(), plate), [items, plate]);
  return <primitive object={model.object} position={[x, y, z]} />;
}
