import { RECIPES, type RecipeId } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { addThumbnail, getThumbnails, recipePictureKey } from '../../../../home/thumbnails';
import { useGameStore } from '../../../../state/useGameStore';
import { isWebGPURenderer } from '../../../settings/rendererBackend';
import type { HomeKit } from '../HomeFurniture';
import { PieceStudio } from '../HomeThumbnails';
import { DishModel } from './props';

/** The size of the dish in the pictures. */
const SERVINGS = 4;

/** Takes the pictures of the recipes, one a frame, the first time the kitchen is opened (TASK-087). */
export function RecipeThumbnails({ palette }: HomeKit) {
  const isOpen = useGameStore((state) => state.panel === 'kitchen');
  return isOpen ? <Studio palette={palette} /> : null;
}

const missingPicture = (): RecipeId | undefined =>
  RECIPES.find(({ id }) => !getThumbnails().has(recipePictureKey(id)))?.id;

function Studio({ palette }: Pick<HomeKit, 'palette'>) {
  const studio = useMemo(() => new PieceStudio(), []);
  useEffect(() => () => studio.dispose(), [studio]);
  useFrame(({ gl, scene }) => {
    // As the furniture, whose cards keep an icon with the WebGPU trial.
    if (isWebGPURenderer(gl)) return;
    const recipeId = missingPicture();
    if (!recipeId) return;
    const dish = new DishModel(recipeId, SERVINGS, palette);
    dish.show({ servings: SERVINGS, main: 1, cut: 1, cooked: 1 });
    const picture = studio.shoot(gl, dish.object, scene.environment);
    dish.dispose();
    addThumbnail(recipePictureKey(recipeId), picture ?? '');
  });
  return null;
}
