// Lua-facing proxy for `Workspace.CurrentCamera`.
// Exposes CameraType, CFrame, FieldOfView, ViewportSize, ScreenPointToRay, ViewportPointToRay.

import type { RuntimeCameraController } from '../camera/cameraController';
import { makeCFrameValue, readCFrameValue } from './cframeBridge';
import { defineAlias } from './luaProxyUtils';

export function createCameraApi(controller: RuntimeCameraController): Record<string, unknown> {
  const api: Record<string, unknown> = {
    Name: 'Camera',
    ClassName: 'Camera',
    IsA: (className: unknown) => {
      const wanted = String(className ?? '').toLowerCase();
      return wanted === 'camera' || wanted === 'instance';
    }
  };
  const stripSelf = (args: unknown[]): unknown[] => (args[0] === api ? args.slice(1) : args);

  defineAlias(
    api,
    ['CameraType', 'cameraType'],
    () => controller.getCameraType(),
    (value) => controller.setCameraType(value)
  );
  defineAlias(
    api,
    ['CFrame', 'cframe'],
    () => {
      const { position, matrix } = controller.getCFrameData();
      return makeCFrameValue(position, matrix);
    },
    (value) => {
      const parsed = readCFrameValue(value);
      if (parsed) controller.setCFrameData(parsed.position, parsed.rotation);
    }
  );
  defineAlias(
    api,
    ['FieldOfView', 'fieldOfView'],
    () => controller.getFieldOfView(),
    (value) => controller.setFieldOfView(Number(value))
  );
  defineAlias(
    api,
    ['ViewportSize', 'viewportSize'],
    () => controller.getViewportSize(),
    () => undefined
  );

  const screenRay = (...raw: unknown[]) => {
    const [x, y, depth] = stripSelf(raw);
    return controller.screenPointToRay(Number(x) || 0, Number(y) || 0, Number(depth) || 0);
  };
  api.ScreenPointToRay = screenRay;
  api.ViewportPointToRay = screenRay;

  return api;
}
