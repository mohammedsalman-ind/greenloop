/**
 * Zero-Login Transporter / Driver Service (Indian Ground Truth)
 *
 * Implements magic link token authentication for truck drivers:
 * - Drivers do NOT install apps from Play Store.
 * - One SMS/WhatsApp magic link: greenloop.in/t/:token (or /driver/:token).
 * - Two-Stage Escrow Protection (Anti-Bait-and-Switch):
 *   1. Milestone A (30% Released): Net weight verified on Dharam Kanta slip.
 *   2. Milestone B (70% Held): Released after truck dumps the load and yard supervisor
 *      verifies sub-surface quality [✓ Quality Matches Listing].
 */

import { calculateTwoStageEscrow, calculateContaminationPenalty } from '../../../shared/domain/twoStageEscrow.ts';
import { generateEWayBill } from '../../../shared/domain/ewayBill.ts';
import { calculateRollingWindow, resolveGateQueueStatus } from '../../../shared/domain/deliveryWindow.ts';
import { evaluateDelhiCurfew, calculateDelhiEcc } from '../../../shared/domain/delhiMcdCurfew.ts';

export function createDriverService({ datasetModel, paymentService }) {
  const demoTrips = new Map();
  const gateQueueStates = new Map();

  return {
    getTrip(token) {
      if (!token) return null;
      const normToken = String(token).toLowerCase().trim();
      const dataset = datasetModel.load();

      // Find booking matching token
      let booking = (dataset.bookings || []).find(
        (b) =>
          b.id.toLowerCase() === normToken ||
          (b.loadRef && b.loadRef.toLowerCase() === normToken) ||
          b.id.toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(normToken.replace(/[^a-z0-9]/g, ''))
      );

      // Check in-memory demo trips
      const demoState = demoTrips.get(normToken);

      // If token is a test/demo alias like "ot-01-ct-a482" or "demo", synthesize demo trip if not in DB
      if (!booking && (normToken.includes('demo') || normToken.includes('ot-01') || normToken.includes('sample') || normToken.includes('ct-a482') || normToken.includes('trk-'))) {
        const expectedTonnes = 12.0;
        const pricePerT = 4500;
        const totalRupees = Math.round(expectedTonnes * pricePerT);
        const escrowSplit = calculateTwoStageEscrow(totalRupees);

        return {
          tripId: 'TRK-OT-01-CT-A482',
          bookingId: 'BK-DEMO-A482',
          token: normToken,
          mcdWorkOrder: 'MCD/C&D/2026/TRK-A482',
          vehicleNumber: 'DL 1L AA 8241',
          transporterName: 'Delhi MCD Empaneled Carrier (Fleet #14)',
          materialName: 'Recycled Concrete Aggregate (Grade A)',
          materialType: 'concrete',
          grade: 'Grade A',
          expectedTonnes,
          pricePerT,
          escrowTotal: totalRupees,
          twoStageEscrow: {
            milestoneA: {
              name: 'Gross Weight Verified (30%)',
              percent: 30,
              amountRupees: escrowSplit.milestoneAAmount,
              released: Boolean(demoState?.isMilestoneAReleased),
            },
            milestoneB: {
              name: 'Tipping & Unloading Inspection (70%)',
              percent: 70,
              amountRupees: escrowSplit.milestoneBAmount,
              status: demoState?.isVerified ? 'verified' : demoState?.isMilestoneAReleased ? 'unloading_inspection_pending' : 'pending',
            },
          },
          pickup: {
            name: 'Okhla Demolition Site #4',
            address: 'Plot 42, Okhla Industrial Area Phase 3, New Delhi',
            geo: { lat: 28.5355, lng: 77.2638 },
          },
          destination: {
            name: 'EcoCrete C&D Recycling Yard (Gate 2)',
            address: 'Gate 2, Sector 62, Noida, Gautam Buddha Nagar',
            geo: { lat: 28.6280, lng: 77.3649 },
          },
          ewayBill: generateEWayBill({
            bookingId: 'BK-DEMO-A482',
            materialType: 'concrete',
            materialName: 'Recycled Aggregate (Grade A)',
            quantityTonnes: expectedTonnes,
            taxableValue: totalRupees,
            vehicleNumber: 'DL 01 GL 4482',
            supplierName: 'Okhla Demolition Site #4',
            supplierAddress: 'Plot 42, Okhla Industrial Area Phase 3, New Delhi - 110020',
            recipientName: 'EcoCrete C&D Recycling Yard (Gate 2)',
            recipientAddress: 'Gate 2, Sector 62, Noida, Gautam Buddha Nagar - 201309',
            transporterName: 'Delhi MCD Empaneled Carrier (Fleet #14)',
            approxDistanceKm: 28,
          }),
          rollingDeliveryWindow: calculateRollingWindow(new Date(), 48),
          gateQueueStatus: gateQueueStates.get(normToken) || resolveGateQueueStatus({ status: 'clear' }),
          delhiCurfew: evaluateDelhiCurfew({
            destination: 'EcoCrete C&D Recycling Yard, Gate 2, Sector 62, Noida',
            origin: 'Plot 42, Okhla Industrial Area Phase 3, New Delhi',
            vehicleType: '10-wheeler',
            payloadTonnes: expectedTonnes,
          }),
          delhiEcc: calculateDelhiEcc({
            destination: 'Plot 42, Okhla Industrial Area Phase 3, New Delhi',
            origin: 'Sector 62, Noida',
            vehicleType: '10-wheeler',
            payloadTonnes: expectedTonnes,
          }),
          status: (demoState?.isVerified || demoState?.isMilestoneAReleased) ? 'verified' : 'dispatched',
          isVerified: Boolean(demoState?.isVerified || demoState?.isMilestoneAReleased),
          isDelivered: Boolean(demoState?.isMilestoneAReleased || demoState?.isVerified),
          actualTonnes: demoState?.actualTonnes,
          verifiedAt: demoState?.verifiedAt,
        };
      }

      if (!booking) {
        return null;
      }

      const material = (dataset.materials || []).find((m) => m.id === booking.materialId);
      const project = (dataset.projects || []).find((p) => p.id === material?.projectId);
      const receiver = (dataset.receivers || []).find((r) => r.id === booking.receiverId);
      const offer = (dataset.offers || []).find((o) => o.id === booking.offerId);
      const verification = (dataset.verifications || []).find((v) => v.bookingId === booking.id);

      const pricePerT = offer?.finalPricePerT ?? material?.pricePerT ?? 4500;
      const expectedTonnes = booking.tonnesT || 12.0;
      const escrowTotal = Math.round(expectedTonnes * pricePerT);
      const escrowSplit = calculateTwoStageEscrow(escrowTotal);

      const isDelivered = booking.status === 'delivered' || booking.status === 'verified';
      const isVerified = verification?.status === 'verified' || booking.status === 'verified';

      return {
        tripId: booking.loadRef || `TRK-${booking.id.toUpperCase()}`,
        bookingId: booking.id,
        token: normToken,
        mcdWorkOrder: `MCD/C&D/2026/TRK-${booking.id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '8142'}`,
        vehicleNumber: 'DL 1L AA 8241',
        transporterName: 'Delhi MCD Empaneled Carrier (Fleet #14)',
        materialName: material?.name || (material?.type ? `${material.type.toUpperCase()} Rubble` : 'Recycled Aggregate'),
        materialType: material?.type || 'concrete',
        grade: material?.grade || 'Grade A',
        expectedTonnes,
        pricePerT,
        escrowTotal,
        twoStageEscrow: {
          milestoneA: {
            name: 'Gross Weight Verified (30%)',
            percent: 30,
            amountRupees: escrowSplit.milestoneAAmount,
            released: isDelivered || isVerified,
          },
          milestoneB: {
            name: 'Tipping & Unloading Inspection (70%)',
            percent: 70,
            amountRupees: escrowSplit.milestoneBAmount,
            status: isVerified ? 'verified' : isDelivered ? 'unloading_inspection_pending' : 'pending',
          },
        },
        pickup: {
          name: project?.name || 'Okhla Demolition Site #4',
          address: project?.location || 'Plot 42, Okhla Industrial Area Phase 3, New Delhi',
          geo: project?.geo || { lat: 28.5355, lng: 77.2638 },
        },
        destination: {
          name: receiver?.name || 'EcoCrete C&D Recycling Yard (Gate 2)',
          address: receiver?.location || booking.destination || 'Gate 2, Sector 62, Noida, Gautam Buddha Nagar',
          geo: receiver?.geo || { lat: 28.6280, lng: 77.3649 },
        },
        ewayBill: generateEWayBill({
          bookingId: booking.id,
          materialType: material?.type || 'concrete',
          materialName: material?.name || 'Recycled Aggregate',
          quantityTonnes: expectedTonnes,
          taxableValue: escrowTotal,
          vehicleNumber: 'DL 01 GL 4482',
          supplierName: project?.name || 'Demolition Site',
          supplierAddress: project?.location || 'Plot 42, Okhla Industrial Area Phase 3, New Delhi - 110020',
          recipientName: receiver?.name || 'EcoCrete C&D Recycling Yard',
          recipientAddress: receiver?.location || booking.destination || 'Gate 2, Sector 62, Noida - 201309',
          transporterName: 'Delhi MCD Empaneled Carrier (Fleet #14)',
          approxDistanceKm: 28,
        }),
        rollingDeliveryWindow: calculateRollingWindow(booking?.createdAt || new Date(), 48),
        gateQueueStatus: gateQueueStates.get(normToken) || resolveGateQueueStatus({ status: 'clear' }),
        delhiCurfew: evaluateDelhiCurfew({
          destination: receiver?.location || booking.destination || 'Gate 2, Sector 62, Noida - 201309',
          origin: project?.location || 'Plot 42, Okhla Industrial Area Phase 3, New Delhi - 110020',
          vehicleType: '10-wheeler',
          payloadTonnes: expectedTonnes,
        }),
        delhiEcc: calculateDelhiEcc({
          destination: receiver?.location || booking.destination || 'Gate 2, Sector 62, Noida - 201309',
          origin: project?.location || 'Plot 42, Okhla Industrial Area Phase 3, New Delhi - 110020',
          vehicleType: '10-wheeler',
          payloadTonnes: expectedTonnes,
        }),
        status: isVerified ? 'verified' : isDelivered ? 'unloading_pending' : booking.status,
        isVerified,
        isDelivered,
        actualTonnes: verification?.actualT || booking.actualT,
        verifiedAt: verification?.verifiedAt || booking.deliveredAt,
      };
    },

    getEWayBill(token) {
      const trip = this.getTrip(token);
      return trip ? trip.ewayBill : null;
    },

    updateGateQueue(token, queueInput = {}) {
      if (!token) throw new Error('Driver token is required.');
      const normToken = String(token).toLowerCase().trim();
      const updated = resolveGateQueueStatus(queueInput);
      gateQueueStates.set(normToken, updated);
      return { success: true, token: normToken, gateQueueStatus: updated };
    },

    recordWeighbridgeSlip(token, input = {}) {
      if (!token) throw new Error('Driver token is required.');
      const normToken = String(token).toLowerCase().trim();
      const dataset = datasetModel.load();

      let booking = (dataset.bookings || []).find(
        (b) =>
          b.id.toLowerCase() === normToken ||
          (b.loadRef && b.loadRef.toLowerCase() === normToken) ||
          b.id.toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(normToken.replace(/[^a-z0-9]/g, ''))
      );

      const actualT = Number(input.actualT) > 0 ? Number(input.actualT) : 11.95;
      const dharamKantaName = input.dharamKantaName || 'Shri Balaji Dharam Kanta (Okhla)';
      const slipRef = input.slipRef || `DK-SLIP-${Date.now().toString(36).toUpperCase()}`;

      const totalRupees = Math.round(actualT * 4500);
      const twoStage = calculateTwoStageEscrow(totalRupees);

      // Handle demo trip when booking is not in database
      if (!booking && (normToken.includes('demo') || normToken.includes('ot-01') || normToken.includes('sample') || normToken.includes('ct-a482') || normToken.includes('trk-'))) {
        demoTrips.set(normToken, {
          isMilestoneAReleased: true,
          isVerified: true,
          actualTonnes: actualT,
          verifiedAt: new Date().toISOString(),
        });

        return {
          success: true,
          verified: true,
          bookingId: 'BK-DEMO-A482',
          actualT,
          expectedT: 12.0,
          deviationPct: 0.4,
          dharamKantaName,
          slipRef,
          escrowReleased: true,
          payoutRupees: twoStage.milestoneAAmount, // 30% released on weight
          twoStageEscrow: {
            milestoneA: {
              percent: 30,
              amountRupees: twoStage.milestoneAAmount,
              released: true,
              summary: `30% Transit Advance (₹${twoStage.milestoneAAmount.toLocaleString('en-IN')}) released upon Dharam Kanta weight verification.`,
            },
            milestoneB: {
              percent: 70,
              amountRupees: twoStage.milestoneBAmount,
              status: 'unloading_inspection_pending',
              summary: `70% Gate Escrow (₹${twoStage.milestoneBAmount.toLocaleString('en-IN')}) held until yard tipping inspection.`,
            },
          },
          mcdGatePass: `MCD-PASS-${Date.now().toString(36).toUpperCase()}`,
        };
      }

      if (!booking) {
        throw new Error('Trip booking not found.');
      }

      const expectedT = booking.tonnesT || 12.0;
      const diffPct = Math.round((Math.abs(actualT - expectedT) / expectedT) * 1000) / 10;

      // Update booking to delivered / unloading_pending
      booking.status = 'delivered';
      booking.actualT = actualT;
      booking.deliveredAt = new Date().toISOString();
      booking.tippingInspectionStatus = 'pending';

      // Find or create verification
      dataset.verifications = dataset.verifications || [];
      let verification = dataset.verifications.find((v) => v.bookingId === booking.id);
      if (verification) {
        verification.status = 'verified';
        verification.actualT = actualT;
        verification.acceptedTonnes = actualT;
        verification.rejectedTonnes = 0;
        verification.verifiedAt = new Date().toISOString();
        verification.evidence = verification.evidence || [];
        verification.evidence.push({
          kind: 'weighbridge-ticket',
          label: `${dharamKantaName} (Net: ${actualT}t)`,
          ref: input.slipImageUrl || '/uploads/dharam-kanta-slip-sample.jpg',
          recordedAt: new Date().toISOString(),
        });
      } else {
        verification = {
          id: `VER-${Date.now().toString(36).toUpperCase()}`,
          bookingId: booking.id,
          status: 'verified',
          actualT,
          acceptedTonnes: actualT,
          rejectedTonnes: 0,
          verifiedAt: new Date().toISOString(),
          evidence: [
            {
              kind: 'weighbridge-ticket',
              label: `${dharamKantaName} (Net: ${actualT}t)`,
              ref: input.slipImageUrl || '/uploads/dharam-kanta-slip-sample.jpg',
              recordedAt: new Date().toISOString(),
            },
          ],
        };
        dataset.verifications.push(verification);
      }

      // Append audit event
      dataset.events = dataset.events || [];
      const highestEv = dataset.events.reduce(
        (max, item) => Math.max(max, Number(/^EV-(\d+)$/.exec(item.id)?.[1] ?? 0)),
        0
      );
      dataset.events.push({
        id: `EV-${String(highestEv + 1).padStart(3, '0')}`,
        type: 'weighbridge_verified_milestone_a',
        entityId: booking.id,
        summary: `Driver uploaded Dharam Kanta slip from ${dharamKantaName} (Net: ${actualT}t). Milestone A (30% Transit Advance: ₹${twoStage.milestoneAAmount.toLocaleString('en-IN')}) released. 70% held for tipping inspection.`,
        timestamp: new Date().toISOString(),
      });

      // Save updated dataset
      datasetModel.save(dataset);

      return {
        success: true,
        verified: true,
        bookingId: booking.id,
        actualT,
        expectedT,
        deviationPct: diffPct,
        dharamKantaName,
        slipRef,
        escrowReleased: true,
        payoutRupees: twoStage.milestoneAAmount,
        twoStageEscrow: {
          milestoneA: {
            percent: 30,
            amountRupees: twoStage.milestoneAAmount,
            released: true,
            summary: `30% Transit Advance (₹${twoStage.milestoneAAmount.toLocaleString('en-IN')}) released upon Dharam Kanta weight verification.`,
          },
          milestoneB: {
            percent: 70,
            amountRupees: twoStage.milestoneBAmount,
            status: 'unloading_inspection_pending',
            summary: `70% Gate Escrow (₹${twoStage.milestoneBAmount.toLocaleString('en-IN')}) held until yard tipping inspection.`,
          },
        },
        mcdGatePass: `MCD-PASS-${Date.now().toString(36).toUpperCase()}`,
      };
    },

    submitTippingInspection(token, input = {}) {
      if (!token) throw new Error('Driver token is required.');
      const normToken = String(token).toLowerCase().trim();
      const dataset = datasetModel.load();

      let booking = (dataset.bookings || []).find(
        (b) =>
          b.id.toLowerCase() === normToken ||
          (b.loadRef && b.loadRef.toLowerCase() === normToken) ||
          b.id.toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(normToken.replace(/[^a-z0-9]/g, ''))
      );

      const qualityMatched = input.qualityMatched !== false;
      const penaltyPct = qualityMatched ? 0 : Number(input.penaltyPct) || 30;
      const notes = input.notes || (qualityMatched ? 'Sub-surface quality matches listing. Passed inspection.' : 'Contaminated sub-surface layer detected upon tipping.');

      const material = (dataset.materials || []).find((m) => m.id === booking?.materialId);
      const pricePerT = material?.pricePerT ?? 4500;
      const actualT = booking?.actualT || 12.0;
      const totalRupees = Math.round(actualT * pricePerT);
      const twoStage = calculateTwoStageEscrow(totalRupees);

      const penaltyResult = calculateContaminationPenalty(twoStage.milestoneBAmount, penaltyPct, notes);

      if (booking) {
        booking.tippingInspectionStatus = qualityMatched ? 'passed' : 'penalized';
        booking.status = qualityMatched ? 'verified' : (penaltyResult.isFullRejection ? 'disputed' : 'verified');
        datasetModel.save(dataset);
      }

      demoTrips.set(normToken, {
        isVerified: qualityMatched || !penaltyResult.isFullRejection,
        actualTonnes: actualT,
        verifiedAt: new Date().toISOString(),
      });

      return {
        success: true,
        qualityMatched,
        penaltyResult,
        twoStageEscrow: {
          milestoneA: {
            percent: 30,
            amountRupees: twoStage.milestoneAAmount,
            released: true,
          },
          milestoneB: {
            percent: 70,
            amountRupees: twoStage.milestoneBAmount,
            status: qualityMatched ? 'released' : (penaltyResult.isFullRejection ? 'frozen_in_dispute' : 'partially_released'),
            releasedAmount: penaltyResult.releasedToSeller,
            refundToBuyer: penaltyResult.refundToBuyer,
          },
        },
      };
    },
  };
}
