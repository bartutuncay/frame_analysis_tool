# ConcreteFrame + MembCheck

An offline browser tool for studying reinforced concrete frames. Open [docs/index.html](docs/index.html) directly or serve the docs directory using GitHub Pages. No installation or server is required.

Select **Frame & details** for the elastic and capacity actions, **Reinforcement** for bar layouts, and **Plan & spectrum** for directional frame inputs. **Whole frame** runs a connected, monotonic membrane pushover with a replayable load sequence. Projects can be saved and reopened as JSON.

The examples use simplified material and hinge models. The frame study uses the 2014 spectrum convention and historical SIA 262 guidance. Mesh-sensitive local limits and loss of convergence do not establish collapse or code compliance.

## Coupled material analysis

1. Choose **Membrane solver** in the left panel. **Frame** uses the original law. The four alternatives use MembCheck MCFT 1987, MCFT 2014, simplified CMM or regularized simplified CSFM for internal forces and stiffness at each Gauss point.
2. **Frame & details** solves a local membrane under the prescribed elastic or capacity actions. If equilibrium fails, the finer mesh retry changes the local discretization explicitly. The original elastic line model, seismic loading and SIA hinge calculations remain independent of the membrane model.
3. **Whole frame** starts with gravity, then increases lateral loading. This connected solve allows forces to redistribute through the members and joints. Choose 20, 40 or 80 nominal increments. The solver can subdivide increments and refine the onset of yielding and peak compressive strain.
4. **Compare all models** queues separate equilibrium runs for the other laws with the same geometry, gravity, lateral pattern, mesh and step settings. The solid curve is the active analysis. Dashed curves use the table colors. Change the active model for its detailed maps and point histories.
5. **Common load** uses the latest shared accepted factor at or below the slider. **Slider load** leaves missing results blank. The small maps and force columns refer to that load. First-limit brackets and last solved factors refer to each complete available path.

Member forces come from integrated element nodal forces on the lower column or left beam face. Shear is positive rightward for columns and upward for beams. Axial tension is positive. Moment is the counterclockwise end action about the face center. Deltas use the native law at the same load. The first-storey column shears sum to the base shear.

## Sensitivity and first yield

In **Whole frame → Sensitivity**, choose one model or all five. The default study varies mesh depth (3, 4, 6 elements across) at 20 nominal load steps and nominal steps (20, 40, 80) at depth 4. **Run settings** changes the baseline. The full grid runs all nine combinations per law. The first-yield option stops after onset and 100% E if reached. Choose the load target for later events. The first-yield bracket spans the previous accepted step and first observed hit. Subsequent thresholds can have wider brackets. Nominal steps can be subdivided. Spread is the maximum minus minimum observed upper bound along each baseline slice. It does not imply convergence.

The [default results](sensitivity.csv) include 25 onset runs plus three CMM paths to the last converged state. At 20 nominal steps the CMM first observed loads fall from 140.63% E to 120.31% and 104.69% with mesh refinement. At depth 4 the 20, 40 and 80 step results are 120.31%, 120.31% and 120.12%. All five first hits are Y links at the left end of B3–C3. The physical Gauss point moves closer to the joint face with refinement. At depth 4 the first longitudinal event is only bracketed between 275% and 300% E. At depth 6 the solver stops at 158.59% before observing longitudinal yield.

The upstream tension chord law for positive axial strain e uses a transfer increment limited by both 0.5 × chord ratio × fct × (1−ρ)/ρ and Ec × e × (1−ρ)/ρ, then caps the sum with Es × e at fy. At the default first CMM event, ρ = 0.262%, mean strain = 41.87 microstrain and Es × e = 8.37 MPa. Projecting the chord multiplies 0.67 by 2.149. This gives enough transfer to reach the 500 MPa crack stress cap. At identical strains the fixed 0.67 CSFM ratio gives 378.49 MPa. This isolates the local chord effect. The independent whole-frame solutions also change the strains. The mean strain threshold is a separate common diagnostic. No crack event by itself establishes a member mechanism.

The app loads precomputed results only for matching inputs. Recalculate to rerun them. CSV load factors from the browser use 1 = 100% E. The bundled CSV labels percentage columns explicitly. Missing thresholds are blank. Use `node study.mjs --solve` then `node build.mjs` to refresh both the samples and the offline tool after solver changes. Use `node study.mjs` alone to regenerate the CSV from saved values.

## Crack width and plots

- Select **Crack width · mm** in the local or whole-frame field menu. Auto uses the coupled solver law, or MCFT 2014 replay on the native frame. The override changes the prediction only. The readout names the active law and whether it is a replay.
- Each cell shows the maximum width among four Gauss points. Lines indicate the estimated crack direction perpendicular to the major principal strain. Line length and density are schematic. Click a cell to inspect its controlling point, or **MembCheck** to inspect the widest opening. The whole-frame peak curve follows the maximum across the mesh, so the governing location can change. Select a dot to revisit an accepted step.
- MCFT takes the positive part of the principal tensile strain above its cracking threshold times directional spacing. Simplified CMM and CSFM use 0.67 times directional spacing times positive principal strain. Their first positive width can occur under gravity. These are smeared estimates sensitive to mesh and user-specified spacing. They do not locate individual physical cracks or establish serviceability compliance.
- Use **Point** for numerical results and **Plots** for a snapshot of the current path. A local solution has one state until you choose **Replay local ramp**. Return to Point and reopen Plots to refresh an in-progress whole-frame path. The response chart accepts strain or load-factor axes, with crack direction, deformed shape and Mohr diagrams for panel stress, crack stress and strain.
- Panel sensitivity and axial stress–shear interaction run independent MembCheck analyses for the selected cell. The default sensitivity direction is pure shear. **Panel inputs** exposes the original stress and strain controls, reference example, file tools and independent analysis. Edits there do not change the structural solve. Use **Restore frame** to return to the recorded data.

## Inspect a membrane point

Click a cell in a joint, beam, column or whole-frame field. Outside the crack map the quadrant sets the Gauss point. In stress views the **MembCheck** button picks the point of highest absolute steel stress in the displayed mesh. Switch the cell number or integration point in the dialog. Global X is right and Y is up.

- **Phase 1** shows strain, total stress, concrete principal stresses, steel response, Mohr circles and crack checks. Expand the reinforcement row to see each contributing layer and edit spacing, aggregate and bond inputs in mm. These settings are included in project JSON.
- **Phase 2** compares MCFT 1987, MCFT 2014, simplified CMM and simplified CSFM. In **Whole frame**, play or scrub the accepted path starting at gravity. In local views, the initial snapshot starts with zero history. **Replay local ramp** independently solves 20 increments of all local actions together, including gravity. It stops at the last converged increment. This path can differ from the snapshot. Elastic and capacity cases are independent.

## Interpretation

The checked row supplies the equilibrium stresses. The other rows replay its strains for point comparisons. Only the whole-frame comparison solves independent structural paths for every model. The equilibrium iterations use numerical material derivatives for MembCheck and an analytical derivative for the native law. Each accepted step commits MCFT plastic history independently at each point. Trial states and rejected increments do not advance the history.

The coupled CSFM adapter ramps the denominator offset from 0 to 0.2 across the first 10 microstrain of transverse tension to remove the upstream strength discontinuity. The original law resumes above that range. Standalone replay without CSFM selected uses the upstream law. No other MembCheck stress law was modified.

A steel event means absolute steel stress reaches yield (average for MCFT, crack stress for CMM and CSFM). Concrete peak means the minor principal strain reaches the specified compression peak strain. Neither establishes a complete hinge or collapse. Limit locations, displacements and the last converged load can depend strongly on mesh, nominal increment and constitutive discontinuities. Check sensitivity before interpreting differences. This small-displacement, monotonic study omits cyclic damage, bar buckling, anchorage failure and second-order effects.

The adapter passes unit strains and engineering shear, sums the cell-weighted steel ratios separately along each axis, and uses MPa and mm. It adopts the frame peak strain 2fc/E and steel yield strength. Zero frame tensile strength selects each MembCheck model’s default tensile strength. Spacing, aggregate and bond are comparison assumptions, independent of bar pitch. A dash denotes an absent layer or unavailable quantity. The frame uses its own hardening and tension stiffening. The comparisons use the upstream steel laws. Crack widths and local stresses are model estimates. See [MembCheck methods](vendor/membcheck/METHODS.md).

## Repository

The tag `frame-only` preserves the standalone frame tool. The tag `membcheck-phases-1-2` preserves the replay-only integration. The coupled tool is on `main`. To publish with GitHub Pages, select the main branch and the /docs directory. No build service is required.

Edit the frame and inspector sources in `src/`. Rebuild with Node.js 22 or later, without dependencies.

```sh
node build.mjs
node build.mjs --check
node test.mjs
```

Tests compare direct and incremental local solutions, check per-model history and verify the material Jacobian, committed history, replay, reconstructed stresses and support force balance. They do not validate the engineering models against experiments.

The unmodified material and crack routines come from [MembCheck](https://github.com/bartutuncay/MembCheck). Their readable source is embedded in the offline page and kept alongside the [notice](vendor/membcheck/NOTICE) and [MPL-2.0 license](vendor/membcheck/LICENSE). The upstream packaging notes describe the standalone MembCheck distribution.

The release also bundles the MembCheck browser solver, panel diagrams and studies. The embedded app, study view and markup have been adapted for the frame path. Their editable source is under `vendor/membcheck` with integration code under `src`. The parent HTML is built offline and contains all runtime dependencies.
