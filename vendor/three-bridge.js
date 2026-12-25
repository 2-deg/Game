import * as THREE from "./three.module.min.js";
import { GLTFLoader } from "./addons/GLTFLoader.js";
import { OrbitControls } from "./addons/OrbitControls.js";
import * as SkeletonUtils from "./addons/SkeletonUtils.js";

window.CV_THREE = { THREE, GLTFLoader, OrbitControls, SkeletonUtils };
window.dispatchEvent(new CustomEvent("cv-three-ready", { detail: window.CV_THREE }));
